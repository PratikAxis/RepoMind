import os
from pathlib import Path

import httpx
from fastapi import FastAPI, Request
from fastapi.middleware.gzip import GZipMiddleware
from fastapi.responses import FileResponse, HTMLResponse, JSONResponse
from fastapi.staticfiles import StaticFiles

BACKEND_URL = os.getenv("BACKEND_URL", "http://backend:8000").rstrip("/")
STATIC_DIR = Path(__file__).resolve().parent / "static"


def _build_index_html() -> str:
    html = (STATIC_DIR / "index.html").read_text(encoding="utf-8")
    css = (STATIC_DIR / "styles.css").read_text(encoding="utf-8")
    return html.replace(
        '<link rel="stylesheet" href="/static/styles.css">',
        f"<style>{css}</style>",
        1,
    )


INDEX_HTML = _build_index_html()

app = FastAPI(title="RepoMind UI", docs_url=None, redoc_url=None, openapi_url=None)
app.add_middleware(GZipMiddleware, minimum_size=500)


class CachedStaticFiles(StaticFiles):
    async def get_response(self, path: str, scope):
        response = await super().get_response(path, scope)
        if response.status_code == 200:
            response.headers["Cache-Control"] = "public, max-age=3600"
        return response


app.mount("/static", CachedStaticFiles(directory=str(STATIC_DIR)), name="static")


@app.api_route("/", methods=["GET", "HEAD"])
async def index():
    return HTMLResponse(
        content=INDEX_HTML,
        headers={"Cache-Control": "no-cache"},
    )


async def _proxy_post(endpoint: str, payload: dict) -> JSONResponse:
    url = f"{BACKEND_URL}/{endpoint.lstrip('/')}"
    try:
        async with httpx.AsyncClient(timeout=180.0) as client:
            res = await client.post(url, json=payload)
        try:
            body = res.json()
        except ValueError:
            body = {"detail": res.text or f"Upstream returned {res.status_code}"}
        return JSONResponse(status_code=res.status_code, content=body)
    except httpx.TimeoutException:
        return JSONResponse(
            status_code=504,
            content={"detail": "Request timed out while waiting for the backend."},
        )
    except httpx.RequestError as exc:
        return JSONResponse(
            status_code=502,
            content={"detail": f"Could not reach the backend: {exc}"},
        )


@app.post("/api/ingest")
async def proxy_ingest(request: Request):
    payload = await request.json()
    return await _proxy_post("/ingest", payload)


@app.post("/api/query")
async def proxy_query(request: Request):
    payload = await request.json()
    return await _proxy_post("/query", payload)
