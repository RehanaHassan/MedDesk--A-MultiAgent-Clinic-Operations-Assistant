"""Back up the Clinic's data: `python -m mediassist.backup`.

Copies the database, the search index and the uploaded Reference Documents into a new
folder, `backups/<date-time>/`. Older backups are never changed or deleted. The three
belong together: the database lists the documents and the index holds their text."""

import shutil
import sqlite3
import sys
import time
from contextlib import closing
from datetime import datetime
from pathlib import Path

from mediassist.config import Settings, get_settings


class BackupError(Exception):
    pass


def back_up(settings: Settings, now: datetime | None = None) -> Path:
    """Make one backup and return its folder."""
    if not settings.database_path.is_file():
        raise BackupError(f"There is no database at {settings.database_path}. Run: python -m mediassist.setup")

    name = (now or datetime.now()).strftime("%Y-%m-%d_%H-%M-%S")
    target = settings.backups_path / name
    # Built under another name first, so a backup that stopped halfway never looks finished.
    partial = settings.backups_path / f"{name}.partial"
    if target.exists():
        raise BackupError(f"{target} already exists")
    partial.mkdir(parents=True)

    _copy_database(settings.database_path, partial / settings.database_path.name)
    for folder in (settings.chroma_path, settings.reference_documents_path):
        if folder.is_dir():
            shutil.copytree(folder, partial / folder.name)
    return _rename(partial, target)


def _rename(partial: Path, target: Path, attempts: int = 60, wait_seconds: float = 0.5) -> Path:
    """Windows refuses to rename a folder while antivirus or indexing still reads the
    files just copied into it. That passes in a moment, so wait for it."""
    for _ in range(attempts - 1):
        try:
            return partial.rename(target)
        except PermissionError:
            time.sleep(wait_seconds)
    return partial.rename(target)


def _copy_database(source: Path, target: Path) -> None:
    """Through SQLite, not a file copy: recent changes can still be in the -wal file."""
    with closing(sqlite3.connect(source)) as original, closing(sqlite3.connect(target)) as copy:
        original.backup(copy)
        result = copy.execute("PRAGMA integrity_check").fetchone()[0]
    if result != "ok":
        raise BackupError(f"The database copy is damaged: {result}")


def main() -> int:
    try:
        print(f"Backed up to {back_up(get_settings())}")
    except (BackupError, OSError, sqlite3.Error) as exc:
        print(f"Backup stopped: {exc}", file=sys.stderr)
        return 1
    return 0


if __name__ == "__main__":
    sys.exit(main())
