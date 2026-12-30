"""The built website, served by the backend so MedDesk has one address (MA-38).

In development Vite serves the frontend on its own port. When MedDesk is shared
(`python -m mediassist.share`), the API and the website come from the same address: this
adds one last route that answers whatever the API doesn't."""

from pathlib import Path

from fastapi import FastAPI, HTTPException, Request
from fastapi.responses import FileResponse


def add_website(app: FastAPI, folder: Path) -> None:
    """Serve the frontend build in `folder`. Call it after every API route is added."""
    root = folder.resolve()
    index = root / "index.html"
    if not index.is_file():
        raise RuntimeError(f"No website build in {root}: run `npm run build` in frontend/")

    @app.api_route("/{path:path}", methods=["GET", "HEAD"], include_in_schema=False)
    def website(path: str, request: Request) -> FileResponse:
        file = (root / path).resolve()
        if file.is_relative_to(root) and file.is_file() and file != index:
            return FileResponse(file)
        # A page address such as /patient/book is opened by the frontend's own router.
        # Anything else that is missing stays a 404, so a wrong API call never gets a page.
        if "text/html" not in request.headers.get("accept", ""):
            raise HTTPException(status_code=404, detail="Not Found")
        # Not cached: after a new build, the page must point at the new files.
        return FileResponse(index, headers={"Cache-Control": "no-cache"})
