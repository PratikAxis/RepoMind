import asyncio
import logging
import os
from contextlib import asynccontextmanager
from pathlib import Path

import httpx
from fastapi import FastAPI, Request
from fastapi.middleware.gzip import GZipMiddleware
from fastapi.responses import HTMLResponse, JSONResponse
from fastapi.staticfiles import StaticFiles

logger = logging.getLogger(__name__)

BACKEND_URL = os.getenv("BACKEND_URL", "http://backend:8000").rstrip("/")
STATIC_DIR = Path(__file__).resolve().parent / "static"
DEFAULT_KEEP_ALIVE_INTERVAL = 600


def _resolve_keep_alive_url() -> str | None:
    enabled = os.getenv("KEEP_ALIVE_ENABLED", "true").strip().lower()
    if enabled in {"0", "false", "no", "off"}:
        return None

    base = os.getenv("KEEP_ALIVE_URL", "").strip() or os.getenv("RENDER_EXTERNAL_URL", "").strip()
    if not base:
        return None

    base = base.rstrip("/")
    return base if base.endswith("/health") else f"{base}/health"


def _get_keep_alive_interval() -> float:
    raw = os.getenv("KEEP_ALIVE_INTERVAL_SECONDS", str(DEFAULT_KEEP_ALIVE_INTERVAL)).strip()
    try:
        return max(30.0, float(raw))
    except ValueError:
        return float(DEFAULT_KEEP_ALIVE_INTERVAL)


async def _keep_alive_loop(target_url: str, interval_seconds: float, stop_event: asyncio.Event) -> None:
    """Periodically ping the public /health URL to keep the hosted service warm."""
    while not stop_event.is_set():
        try:
            await asyncio.wait_for(stop_event.wait(), timeout=interval_seconds)
            break
        except asyncio.TimeoutError:
            pass

        try:
            async with httpx.AsyncClient(timeout=15.0) as client:
                res = await client.get(target_url)
                logger.info("Keep-alive ping to %s returned %s", target_url, res.status_code)
        except httpx.HTTPError as exc:
            logger.warning("Keep-alive ping to %s failed: %s", target_url, exc)


@asynccontextmanager
async def lifespan(_app: FastAPI):
    target_url = _resolve_keep_alive_url()
    stop_event = asyncio.Event()
    task = None
    if target_url:
        interval = _get_keep_alive_interval()
        logger.info("Starting keep-alive heartbeat for %s every %.0fs", target_url, interval)
        task = asyncio.create_task(_keep_alive_loop(target_url, interval, stop_event))
    try:
        yield
    finally:
        if task is not None:
            stop_event.set()
            await task


def _build_index_html() -> str:
    html = (STATIC_DIR / "index.html").read_text(encoding="utf-8")
    css = (STATIC_DIR / "styles.css").read_text(encoding="utf-8")
    return html.replace(
        '<link rel="stylesheet" href="/static/styles.css">',
        f"<style>{css}</style>",
        1,
    )


INDEX_HTML = _build_index_html()

app = FastAPI(
    title="RepoMind UI",
    docs_url=None,
    redoc_url=None,
    openapi_url=None,
    lifespan=lifespan,
)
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


@app.api_route("/health", methods=["GET", "HEAD"])
async def health_check():
    backend_status = "unreachable"
    try:
        async with httpx.AsyncClient(timeout=2.0) as client:
            res = await client.get(f"{BACKEND_URL}/health")
        backend_status = "ok" if res.status_code == 200 else f"http_{res.status_code}"
    except httpx.HTTPError:
        backend_status = "unreachable"

    return JSONResponse(
        status_code=200,
        content={
            "status": "ok",
            "service": "RepoMind UI",
            "backend": backend_status,
        },
        headers={"Cache-Control": "no-store"},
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
