"""
O-Finance Private Financial OS — FastAPI Application Entry Point
Phase 2.1 Backend Foundation
"""

import logging
import os
from pathlib import Path
from contextlib import asynccontextmanager
from typing import AsyncGenerator
from fastapi import FastAPI, HTTPException, Request, status
from fastapi.middleware.cors import CORSMiddleware
from fastapi.middleware.gzip import GZipMiddleware
from fastapi.staticfiles import StaticFiles
from fastapi.responses import FileResponse

from app.core.config import settings
from app.core.security_middleware import SecurityHardeningMiddleware
from app.core.database import get_engine
from app.core.http_client import close_shared_http_client
from app.api.v1.router import api_v1_router
from app.schemas.health import HealthCheckDto
from app.services.health_service import HealthService

# Configure logging
logging.basicConfig(
    level=getattr(logging, settings.log_level.upper(), logging.INFO),
    format="%(asctime)s [%(levelname)s] %(name)s: %(message)s",
)
logger = logging.getLogger("ofinance.main")


@asynccontextmanager
async def lifespan(app: FastAPI) -> AsyncGenerator[None, None]:
    """Manages application startup and graceful shutdown."""
    logger.info(
        "Starting O-Finance Backend (Env: %s, Host: %s:%s)...",
        settings.app_env,
        settings.app_host,
        settings.app_port,
    )
    # Ensure local API authentication token is initialized in non-test environments
    effective_token = settings.get_effective_api_token()
    if effective_token:
        logger.info("API Bearer authentication enforced for all /api/v1/* endpoints.")

    # Initialize database engine and ensure tables exist (desktop offline-first mode)
    engine = get_engine()
    if engine is not None:
        try:
            from app.core.database import Base
            async with engine.begin() as conn:
                # Create all tables if they don't exist (safe idempotent operation)
                await conn.run_sync(Base.metadata.create_all)
            logger.info("Database tables ensured (idempotent creation).")
        except Exception as e:
            logger.warning(f"Database initialization warning: {e}")
    yield
    # Cleanup shared HTTP pool & database engine pools
    await close_shared_http_client()
    engine = get_engine()
    if engine is not None:
        logger.info("Disposing async database connection pool...")
        await engine.dispose()
    logger.info("O-Finance Backend stopped.")


app = FastAPI(
    title="O-Finance Private Financial OS API",
    version="0.4.0",
    description=(
        "Local-First Private Financial Operating System Backend. "
        "Provides REST endpoints for OFinanceAssistant, multi-institution account feeds, "
        "and Beancount plain-text double-entry integration."
    ),
    lifespan=lifespan,
    docs_url=None if settings.app_env == "production" else "/docs",
    redoc_url=None if settings.app_env == "production" else "/redoc",
    openapi_url=None if settings.app_env == "production" else "/openapi.json",
)


# Defensive Security Hardening (optional private-cloud auth + security headers)
app.add_middleware(SecurityHardeningMiddleware)

# GZip response compression for large JSON/ledger payloads & static assets
app.add_middleware(GZipMiddleware, minimum_size=1000)

# CORS configuration (Bearer/Header token auth only; ambient cookies disabled)
app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origins,
    allow_credentials=False,
    allow_methods=["GET", "POST", "PUT", "DELETE", "OPTIONS"],
    allow_headers=["Authorization", "Content-Type", "X-OFinance-Token", "X-OFinance-Client"],
)


# Mount API v1 Routes (/api/v1/...)
app.include_router(api_v1_router)


@app.get(
    "/healthz",
    response_model=HealthCheckDto,
    status_code=status.HTTP_200_OK,
    tags=["System"],
    summary="Health & Liveness Probe",
    description="Returns live system health, PostgreSQL database reachability, and AI key configuration status.",
)
async def healthz() -> HealthCheckDto:
    """System health check endpoint."""
    return await HealthService.get_health_status()


# Host SPA Frontend (dist/) when directory exists
project_root = Path(__file__).resolve().parent.parent.parent
_dist_override = os.getenv("OFINANCE_DIST_DIR", "").strip()
dist_dir = Path(_dist_override) if _dist_override else (project_root / "dist")
assets_dir = dist_dir / "assets"

if assets_dir.is_dir():
    app.mount("/assets", StaticFiles(directory=str(assets_dir)), name="assets")

@app.get("/{full_path:path}", tags=["System"], summary="SPA Catch-all Router")
async def spa_catch_all(request: Request, full_path: str):
    """
    Catch-all router for SPA frontend.
    Returns dist/index.html for client-side routing unless API/docs endpoints or non-HTML API root request.
    """
    if full_path.startswith("api/") or full_path == "api":
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="API endpoint not found.",
        )
    if full_path == "healthz" or full_path in ("docs", "redoc", "openapi.json"):
        return {
            "system": "O-Finance Private Financial OS",
            "version": "0.4.0",
            "status": "operational",
            "docs": "/docs",
            "health": "/healthz",
        }

    index_html = dist_dir / "index.html"
    if index_html.is_file():
        accept = request.headers.get("accept", "")
        # If API client requests root / without HTML accept header (e.g., test suite)
        if full_path == "" and "text/html" not in accept:
            return {
                "system": "O-Finance Private Financial OS",
                "version": "0.4.0",
                "status": "operational",
                "docs": "/docs",
                "health": "/healthz",
            }
        return FileResponse(str(index_html))

    return {
        "system": "O-Finance Private Financial OS",
        "version": "0.4.0",
        "status": "operational",
        "docs": "/docs",
        "health": "/healthz",
    }


if __name__ == "__main__":
    import uvicorn

    # Desktop workstation mode: FastAPI runs on 127.0.0.1:8000 for Electron integration
    if settings.app_env == "desktop":
        uvicorn.run(
            "app.main:app",
            host="127.0.0.1",
            port=8000,
            reload=False,
            log_level="info",
        )
    else:
        uvicorn.run(
            "app.main:app",
            host=settings.app_host,
            port=settings.app_port,
            reload=settings.app_env == "development",
        )
