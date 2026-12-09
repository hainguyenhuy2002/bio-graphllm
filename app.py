from __future__ import annotations

import os
from contextlib import asynccontextmanager
from pathlib import Path

import httpx
from fastapi import FastAPI, Request
from fastapi.responses import FileResponse, JSONResponse, Response, StreamingResponse
from fastapi.staticfiles import StaticFiles

PUBLIC = Path(__file__).resolve().with_name("public")
UPSTREAM = os.environ.get("DSPI_UPSTREAM", "").strip().rstrip("/")
TYPES = {"liver_cancer", "gastric_cancer", "colon_cancer", "biliary_tract_cancer", "breast_cancer"}
HOP_HEADERS = {"connection", "keep-alive", "transfer-encoding", "upgrade", "proxy-connection",
               "te", "trailer", "host", "content-length", "proxy-authenticate", "proxy-authorization"}


@asynccontextmanager
async def lifespan(app):
    if not UPSTREAM:
        raise RuntimeError("Set DSPI_UPSTREAM in .env and start the website with bash start.sh")
    async with httpx.AsyncClient(timeout=httpx.Timeout(120, connect=5), trust_env=False) as client:
        app.state.upstream = client
        yield


app = FastAPI(lifespan=lifespan, docs_url=None, redoc_url=None, openapi_url=None)
app.mount("/assets", StaticFiles(directory=PUBLIC / "assets"), name="assets")


@app.get("/", include_in_schema=False)
@app.get("/synergy-atlas", include_in_schema=False)
@app.get("/synergy-atlas/", include_in_schema=False)
async def interface():
    return FileResponse(PUBLIC / "index.html", headers={"Cache-Control": "no-cache"})


@app.get("/atlas-health")
async def atlas_health():
    return {"status": "ok"}


@app.get("/api/rankings")
async def rankings(request: Request, cancer_type: str, top_k: int = 15):
    if cancer_type not in TYPES or not 1 <= top_k <= 15:
        return JSONResponse({"detail": "Choose a supported cancer type and a limit from 1 to 15."}, 422)
    try:
        result = await request.app.state.upstream.get(
            f"{UPSTREAM}/drug-combinations/by-cancer",
            params={"cancer_type": cancer_type, "top_k": top_k}, timeout=12,
        )
        result.raise_for_status()
        payload = result.json()
        if not isinstance(payload, list):
            raise ValueError("Expected a ranking array")
    except (httpx.HTTPError, ValueError):
        return JSONResponse({"detail": "The ranking service is temporarily unavailable."}, 502)
    return JSONResponse(payload, headers={"Cache-Control": "no-store"})


@app.api_route("/{path:path}", methods=["GET", "POST", "OPTIONS", "HEAD"], include_in_schema=False)
async def existing_api(request: Request, path: str):
    """Keep the previous public API paths reachable if ngrok uses the shared domain."""
    if path not in {"health", "cell-lines", "cell-lines/by-cancer", "drug-combinations/by-cancer",
                     "predict", "predict/stream", "knowledge/generate", "docs", "redoc", "openapi.json",
                     "docs/oauth2-redirect"}:
        return Response(status_code=404)
    client = request.app.state.upstream
    headers = [(key, value) for key, value in request.headers.items() if key.lower() not in HOP_HEADERS]
    upstream_request = client.build_request(
        request.method, f"{UPSTREAM}/{path}", params=request.query_params, headers=headers,
        content=request.stream() if request.method == "POST" else None,
    )
    try:
        response = await client.send(upstream_request, stream=True)
    except httpx.HTTPError:
        return JSONResponse({"detail": "DSPI is temporarily unavailable."}, 502)
    forwarded = {key: value for key, value in response.headers.items() if key.lower() not in HOP_HEADERS}

    async def stream():
        try:
            async for chunk in response.aiter_raw():
                yield chunk
        finally:
            await response.aclose()

    return StreamingResponse(stream(), status_code=response.status_code, headers=forwarded)
