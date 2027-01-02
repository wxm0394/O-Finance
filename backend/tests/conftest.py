"""
Pytest configuration and shared fixtures for O-Finance Backend tests.
"""

import os
from typing import AsyncGenerator
import pytest
import pytest_asyncio
from httpx import ASGITransport, AsyncClient

# Ensure test environment defaults
os.environ["APP_ENV"] = "test"
os.environ["LOG_LEVEL"] = "WARNING"

from app.main import app
from app.core.config import settings
import app.core.database as db_module


@pytest.fixture(autouse=True)
def reset_settings_env(monkeypatch):
    """
    Ensure each test runs with predictable test configuration.
    Explicitly clears any live secrets, cached DB singletons, and dependency overrides.
    """
    monkeypatch.setattr(settings, "app_env", "test")
    monkeypatch.setattr(settings, "gemini_api_key", None)
    monkeypatch.setattr(settings, "llm_api_key", None)
    monkeypatch.setattr(settings, "database_url", None)
    monkeypatch.setattr(settings, "api_auth_token", None)
    monkeypatch.setattr(settings, "snapshot_signing_secret", None)
    monkeypatch.setattr(settings, "csv_import_trust_client_confidence", False)
    monkeypatch.setattr(db_module, "_async_engine", None)
    monkeypatch.setattr(db_module, "_async_session_factory", None)
    monkeypatch.setattr(db_module, "_async_engine_url", None)
    app.dependency_overrides.clear()
    yield
    app.dependency_overrides.clear()


@pytest_asyncio.fixture
async def async_client() -> AsyncGenerator[AsyncClient, None]:
    """
    Asynchronous HTTP test client bound directly to the FastAPI ASGI application.
    """
    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://testserver") as client:
        yield client
