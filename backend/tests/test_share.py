"""One address for the website and the API, and the backup made before sharing (MA-38)."""

import sqlite3
from contextlib import closing
from datetime import datetime
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

from mediassist import backup, share
from mediassist.backup import BackupError, back_up
from mediassist.llm import LLMFactory
from mediassist.main import create_app
from tests.routes import api_routes

PAGE = {"Accept": "text/html,application/xhtml+xml"}
NOW = datetime(2026, 12, 30, 9, 0)


@pytest.fixture
def site_app(settings, tmp_path, token_verifier, mailer, accounts, scripted_llm, embedder):
    dist = tmp_path / "dist"
    (dist / "assets").mkdir(parents=True)
    (dist / "index.html").write_text("<title>MedDesk</title>")
    (dist / "assets" / "app.js").write_text("run()")
    (tmp_path / "secret.txt").write_text("secret")
    return create_app(
        settings,
        token_verifier=token_verifier,
        mailer=mailer,
        accounts=accounts,
        llm=LLMFactory.from_models(scripted_llm),
        embedder=embedder,
        website=dist,
    )


@pytest.fixture
def site(site_app):
    with TestClient(site_app) as client:
        yield client


@pytest.mark.parametrize("path", ["/", "/sign-in", "/patient/book", "/doctor/patients/3", "/admin/doctors"])
def test_page_addresses_open_the_website(site, path):
    response = site.get(path, headers=PAGE)

    assert response.status_code == 200
    assert "MedDesk" in response.text
    assert response.headers["cache-control"] == "no-cache"


def test_built_files_are_served(site):
    response = site.get("/assets/app.js")

    assert response.text == "run()"
    assert "javascript" in response.headers["content-type"]


def test_the_api_still_answers_first(site):
    assert site.get("/health", headers=PAGE).json()["status"] == "ok"
    assert site.get("/patients", headers=PAGE).status_code == 401


def test_a_missing_file_or_api_path_is_404_not_a_page(site):
    assert site.get("/assets/old.js").status_code == 404
    assert site.get("/no-such-api", headers={"Accept": "application/json"}).status_code == 404


@pytest.mark.parametrize("path", ["/%2e%2e/secret.txt", "/..%2fsecret.txt", "/assets/..%2f..%2fsecret.txt", "/..%5csecret.txt"])
def test_files_outside_the_build_are_never_served(site, path):
    response = site.get(path)

    assert response.status_code == 404
    assert "secret" not in response.text


def test_the_website_adds_no_api_route(site_app, app):
    assert api_routes(site_app) == api_routes(app)


def test_without_a_build_only_the_api_is_served(client):
    assert client.get("/sign-in", headers=PAGE).status_code == 404


def test_backup_has_changes_still_in_the_wal_and_the_documents(settings):
    settings = settings.model_copy(update={"backups_path": settings.database_path.parent / "backups"})
    for folder in (settings.chroma_path, settings.reference_documents_path):
        folder.mkdir()
        (folder / "1.md").write_text("text")
    with closing(sqlite3.connect(settings.database_path)) as live:
        live.execute("PRAGMA journal_mode=WAL")
        live.execute("CREATE TABLE t (x)")
        live.execute("INSERT INTO t VALUES (42)")
        live.commit()  # still open, so this is only in the -wal file

        folder = back_up(settings, NOW)

    assert folder.name == "2026-12-30_09-00-00"
    assert [p.name for p in settings.backups_path.iterdir()] == [folder.name]
    with closing(sqlite3.connect(folder / "test.db")) as copy:
        assert copy.execute("SELECT x FROM t").fetchall() == [(42,)]
    assert (folder / "chroma" / "1.md").read_text() == "text"
    assert (folder / "reference_documents" / "1.md").read_text() == "text"


def test_backup_never_replaces_an_older_one(settings):
    settings = settings.model_copy(update={"backups_path": settings.database_path.parent / "backups"})
    sqlite3.connect(settings.database_path).close()
    back_up(settings, NOW)

    with pytest.raises(BackupError, match="already exists"):
        back_up(settings, NOW)


def test_backup_waits_while_windows_holds_the_new_files(settings, monkeypatch):
    settings = settings.model_copy(update={"backups_path": settings.database_path.parent / "backups"})
    sqlite3.connect(settings.database_path).close()
    rename, refusals = Path.rename, [PermissionError(5, "Access is denied")] * 2

    def busy_at_first(self, target):
        if refusals:
            raise refusals.pop()
        return rename(self, target)

    monkeypatch.setattr(Path, "rename", busy_at_first)
    monkeypatch.setattr(backup.time, "sleep", lambda _seconds: None)

    assert back_up(settings, NOW).is_dir()
    assert refusals == []


def test_backup_without_a_database_says_so(settings):
    with pytest.raises(BackupError, match="no database"):
        back_up(settings.model_copy(update={"backups_path": settings.database_path.parent / "backups"}), NOW)


def test_public_without_tailscale_stops_before_anything_happens(monkeypatch, tmp_path):
    monkeypatch.setattr(share.shutil, "which", lambda _name: None)
    monkeypatch.setenv("ProgramFiles", str(tmp_path))
    monkeypatch.setattr(share, "back_up", lambda _settings: pytest.fail("must not back up"))

    with pytest.raises(share.ShareError, match="Tailscale is not installed"):
        share.run(["--public"])
