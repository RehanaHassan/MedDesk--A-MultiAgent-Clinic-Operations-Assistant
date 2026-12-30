"""Run MedDesk at one address: `python -m mediassist.share [--public]` (MA-38).

Backs up the data, builds the website, then serves the website and the API together on
http://localhost:8000. With `--public`, Tailscale Funnel also gives it a public https
address until this command stops. `start-meddesk.cmd` at the repo root runs this."""

import argparse
import os
import shutil
import socket
import sqlite3
import subprocess
import sys
from collections.abc import Sequence
from pathlib import Path

import uvicorn

from mediassist.backup import BackupError, back_up
from mediassist.config import REPO_ROOT, get_settings
from mediassist.main import create_app

FRONTEND = REPO_ROOT / "frontend"
# Only this computer can connect directly; the public address goes through Tailscale.
HOST = "127.0.0.1"


class ShareError(Exception):
    pass


def find_tailscale() -> str:
    default = Path(os.environ.get("ProgramFiles", r"C:\Program Files")) / "Tailscale" / "tailscale.exe"
    found = shutil.which("tailscale") or (str(default) if default.is_file() else None)
    if not found:
        raise ShareError("Tailscale is not installed. Get it from https://tailscale.com/download and sign in.")
    return found


def check_port(port: int) -> None:
    with socket.socket() as probe:
        probe.settimeout(1)
        if probe.connect_ex((HOST, port)) == 0:
            raise ShareError(f"Port {port} is in use. Is MedDesk already running? Stop it first.")


def build_website() -> Path:
    npm = shutil.which("npm")
    if not npm or not (FRONTEND / "node_modules").is_dir():
        raise ShareError("The frontend is not installed. Run `npm install` in frontend/ first.")
    # "/" makes the website call the API at its own address, whatever that is.
    env = {**os.environ, "VITE_API_BASE_URL": "/"}
    if subprocess.run([npm, "run", "build"], cwd=FRONTEND, env=env).returncode != 0:
        raise ShareError("The website did not build; see the messages above.")
    return FRONTEND / "dist"


def run(argv: Sequence[str] | None = None) -> None:
    parser = argparse.ArgumentParser(prog="python -m mediassist.share", description="Run MedDesk at one address.")
    parser.add_argument("--public", action="store_true", help="also open it to the internet with Tailscale Funnel")
    parser.add_argument("--port", type=int, default=8000)
    args = parser.parse_args(argv)

    # Everything that can be wrong is checked before anything is made or opened.
    tailscale = find_tailscale() if args.public else None
    check_port(args.port)

    settings = get_settings()
    print(f"Backed up to {back_up(settings)}", flush=True)
    app = create_app(settings, website=build_website())

    print(f"\nMedDesk: http://localhost:{args.port}   (Ctrl+C stops it)\n", flush=True)
    funnel = None
    try:
        if tailscale:
            # In the foreground, so the public address closes when this process ends it.
            # It prints the address, or how to turn Funnel on.
            funnel = subprocess.Popen([tailscale, "funnel", str(args.port)])
        uvicorn.run(app, host=HOST, port=args.port)
    finally:
        if funnel:
            funnel.terminate()
            funnel.wait(timeout=10)


def main() -> int:
    try:
        run()
    except (ShareError, BackupError, OSError, sqlite3.Error) as exc:
        print(f"MedDesk did not start: {exc}", file=sys.stderr)
        return 1
    except KeyboardInterrupt:
        pass
    return 0


if __name__ == "__main__":
    sys.exit(main())
