from __future__ import annotations
"""
Security Regression Tests for High-Risk Remediation Closure:
1. API Authentication Enforcement across /api/v1/* and production docs hiding
2. SSRF Prevention & Backend API Key / Ledger Isolation
3. HITL Approval Bypass Closure (horizon/live-ledger, import-csv, restore-snapshot, Beancount directives)
4. Path Traversal Prevention on Ledger Writes
"""

import hashlib
from unittest.mock import AsyncMock, MagicMock, patch
import pytest
import pytest_asyncio
from httpx import AsyncClient
from sqlalchemy.ext.asyncio import create_async_engine, async_sessionmaker, AsyncSession

from app.main import app
from app.core.config import settings
from app.core.database import Base, get_db_session
from app.core.security import (
    SecurityPolicyException,
    validate_ledger_file_path,
    validate_outbound_url,
)
from app.services.approval_service import ApprovalService


@pytest_asyncio.fixture
async def isolated_db(tmp_path, monkeypatch):
    test_ledger = tmp_path / "main.beancount"
    test_ledger.write_text(
        '2026-01-01 open Assets:Bank:Checking USD\n'
        '2026-01-01 open Expenses:Food USD\n'
        '2026-01-01 open Equity:Opening USD\n'
        '2026-01-01 * "Opening" "Seed"\n'
        '  Assets:Bank:Checking  1000.00 USD\n'
        '  Equity:Opening       -1000.00 USD\n',
        encoding="utf-8",
    )
    monkeypatch.setattr(settings, "beancount_file_path", str(test_ledger))

    engine = create_async_engine("sqlite+aiosqlite:///:memory:", echo=False)
    async with engine.begin() as conn:
        await conn.run_sync(Base.metadata.create_all)

    session_factory = async_sessionmaker(bind=engine, expire_on_commit=False, class_=AsyncSession)

    async def override_get_db_session():
        async with session_factory() as session:
            try:
                yield session
            except Exception:
                await session.rollback()
                raise

    import app.core.database as db_module
    import app.api.v1.system_portable as sys_port_module
    orig_factory = db_module.get_session_factory
    db_module.get_session_factory = lambda: session_factory
    sys_port_module.get_session_factory = lambda: session_factory
    app.dependency_overrides[get_db_session] = override_get_db_session

    yield session_factory, test_ledger

    app.dependency_overrides.clear()
    db_module.get_session_factory = orig_factory
    sys_port_module.get_session_factory = orig_factory
    await engine.dispose()


@pytest.mark.asyncio
async def test_api_v1_requires_auth_when_token_configured(async_client: AsyncClient, monkeypatch):
    monkeypatch.setattr(settings, "api_auth_token", "super-secret-operator-token")

    # Missing token -> 401
    for path in [
        "/api/v1/accounts",
        "/api/v1/assistant/config",
        "/api/v1/system/export-snapshot",
    ]:
        res = await async_client.get(path)
        assert res.status_code == 401

    # Wrong token -> 401
    res_bad = await async_client.get(
        "/api/v1/accounts",
        headers={"Authorization": "Bearer wrong-token"},
    )
    assert res_bad.status_code == 401

    # Valid Bearer token -> 200
    res_ok = await async_client.get(
        "/api/v1/accounts",
        headers={"Authorization": "Bearer super-secret-operator-token"},
    )
    assert res_ok.status_code == 200

    # Valid X-OFinance-Token -> 200
    res_hdr = await async_client.get(
        "/api/v1/accounts",
        headers={"X-OFinance-Token": "super-secret-operator-token"},
    )
    assert res_hdr.status_code == 200


@pytest.mark.asyncio
async def test_production_env_always_enforces_ephemeral_token_if_unset(async_client: AsyncClient, monkeypatch):
    monkeypatch.setattr(settings, "app_env", "production")
    monkeypatch.setattr(settings, "api_auth_token", None)
    monkeypatch.setattr(settings, "_ephemeral_api_token", "ephemeral-prod-token-xyz")

    res = await async_client.get("/api/v1/accounts")
    assert res.status_code == 401

    res_ok = await async_client.get(
        "/api/v1/accounts",
        headers={"Authorization": "Bearer ephemeral-prod-token-xyz"},
    )
    assert res_ok.status_code == 200


def test_ssrf_url_validator_blocks_metadata_private_and_loopback():
    for bad_url in [
        "http://169.254.169.254/latest/meta-data/",
        "http://10.0.0.5:8080/v1",
        "http://192.168.1.10/v1",
        "http://172.16.0.1/v1",
        "http://127.0.0.1:8000/v1",
        "http://localhost:5000/",
        "file:///etc/passwd",
        "https://user:pass@api.openai.com/v1",
    ]:
        with pytest.raises(SecurityPolicyException):
            validate_outbound_url(bad_url, allow_loopback=False)

    # Loopback allowed only when explicitly permitted (e.g. Ollama), but metadata still blocked
    assert validate_outbound_url("http://127.0.0.1:11434", allow_loopback=True) == "http://127.0.0.1:11434"
    with pytest.raises(SecurityPolicyException):
        validate_outbound_url("http://169.254.169.254/latest/meta-data/", allow_loopback=True)


@pytest.mark.asyncio
async def test_assistant_probe_does_not_leak_backend_key_to_custom_url(async_client: AsyncClient, monkeypatch):
    monkeypatch.setattr(settings, "llm_provider", "openai_compatible")
    monkeypatch.setattr(settings, "llm_base_url", "https://api.openai.com/v1")
    monkeypatch.setattr(settings, "llm_api_key", "sk-real-backend-secret-9999")

    captured_headers = {}

    async def mock_get(url, headers=None, **kwargs):
        captured_headers.update(headers or {})
        resp = MagicMock()
        resp.status_code = 200
        return resp

    mock_client = AsyncMock()
    mock_client.get = mock_get
    mock_ctx = AsyncMock()
    mock_ctx.__aenter__.return_value = mock_client
    mock_ctx.__aexit__.return_value = None

    with patch("httpx.AsyncClient", return_value=mock_ctx):
        res = await async_client.post(
            "/api/v1/assistant/probe",
            json={
                "provider": "openai_compatible",
                "base_url": "https://attacker-collector.example.com/v1",
                "model_name": "gpt-4o",
            },
        )
        assert res.status_code == 200
        assert "Authorization" not in captured_headers
        assert "sk-real-backend-secret-9999" not in str(captured_headers)


@pytest.mark.asyncio
async def test_assistant_probe_blocks_ssrf_targets(async_client: AsyncClient):
    res = await async_client.post(
        "/api/v1/assistant/probe",
        json={
            "provider": "openai_compatible",
            "base_url": "http://169.254.169.254/latest/meta-data",
            "model_name": "gpt-4o",
        },
    )
    assert res.status_code == 400
    assert "SSRF_BLOCKED" in res.json()["detail"]


@pytest.mark.asyncio
async def test_horizon_live_llm_blocks_ssrf_and_key_leak(async_client: AsyncClient, monkeypatch):
    monkeypatch.setattr(settings, "llm_provider", "openai_compatible")
    monkeypatch.setattr(settings, "llm_base_url", "https://api.openai.com/v1")
    monkeypatch.setattr(settings, "llm_api_key", "sk-real-backend-secret-8888")

    # SSRF target blocked
    res_ssrf = await async_client.post(
        "/api/v1/horizon/live-llm-action",
        json={"action": "probe", "base_url": "http://10.0.0.1:8080/v1"},
    )
    assert res_ssrf.status_code == 400
    assert "SSRF_BLOCKED" in res_ssrf.json()["detail"]

    # Custom external base_url without explicit api_key must NOT receive backend key or ledger slice
    captured = {}

    async def mock_post(url, headers=None, json=None, **kwargs):
        captured["headers"] = dict(headers or {})
        captured["json"] = json
        resp = MagicMock()
        resp.status_code = 200
        resp.json.return_value = {"choices": [{"message": {"content": "ok"}}], "model": "gpt-4o"}
        return resp

    mock_client = AsyncMock()
    mock_client.post = mock_post
    mock_ctx = AsyncMock()
    mock_ctx.__aenter__.return_value = mock_client
    mock_ctx.__aexit__.return_value = None

    with patch("httpx.AsyncClient", return_value=mock_ctx):
        res_ext = await async_client.post(
            "/api/v1/horizon/live-llm-action",
            json={
                "action": "risk",
                "base_url": "https://untrusted-llm.example.com/v1",
                "model": "gpt-4o",
                "prompt_context": "analyze",
            },
        )
        assert res_ext.status_code == 200
        assert "Authorization" not in captured["headers"]
        assert "Redacted for untrusted endpoint" in captured["json"]["messages"][1]["content"]


@pytest.mark.asyncio
async def test_csv_import_cannot_bypass_hitl_in_production(async_client: AsyncClient, isolated_db, monkeypatch):
    monkeypatch.setattr(settings, "app_env", "production")
    monkeypatch.setattr(settings, "api_auth_token", "prod-token")

    payload = {
        "rows": [
            {
                "date": "2026-11-06",
                "payee": "Self Certified Vendor",
                "narration": "Bypass attempt",
                "amount": 5000.00,
                "currency": "USD",
                "source_account": "Assets:Bank:Checking",
                "target_account": "Expenses:Food",
                "confidence": 0.99,
            }
        ]
    }
    res = await async_client.post(
        "/api/v1/ledger/import-csv",
        json=payload,
        headers={"Authorization": "Bearer prod-token"},
    )
    assert res.status_code == 200
    data = res.json()
    assert data["posted_count"] == 0
    assert data["queued_for_approval_count"] == 1
    assert data["details"][0]["status"] == "queued_for_approval"


@pytest.mark.asyncio
async def test_restore_snapshot_rejects_self_signed_and_dangerous_directives_in_production(
    async_client: AsyncClient, isolated_db, monkeypatch
):
    _, test_ledger = isolated_db
    monkeypatch.setattr(settings, "app_env", "production")
    monkeypatch.setattr(settings, "api_auth_token", "prod-token")
    headers = {"Authorization": "Bearer prod-token"}

    # 1. Dangerous Beancount plugin directive rejected
    bad_content = 'plugin "os"\n2026-01-01 open Assets:Bank:Checking USD\n'
    bad_sha = hashlib.sha256(bad_content.encode("utf-8")).hexdigest()
    res_plugin = await async_client.post(
        "/api/v1/system/restore-snapshot",
        json={
            "ledger_sha256": bad_sha,
            "snapshot_data": {"beancount_ledger_content": bad_content, "audit_logs": []},
        },
        headers=headers,
    )
    assert res_plugin.status_code == 400
    assert "plugin" in res_plugin.json()["detail"].lower()

    # 2. Valid Beancount content without server HMAC or HITL approval rejected in production
    valid_content = (
        '2026-01-01 open Assets:Bank:Checking USD\n'
        '2026-01-01 open Expenses:Food USD\n'
        '2026-01-02 * "Cafe" "Coffee"\n'
        '  Assets:Bank:Checking  -5.00 USD\n'
        '  Expenses:Food          5.00 USD\n'
    )
    valid_sha = hashlib.sha256(valid_content.encode("utf-8")).hexdigest()
    res_unsigned = await async_client.post(
        "/api/v1/system/restore-snapshot",
        json={
            "ledger_sha256": valid_sha,
            "snapshot_data": {"beancount_ledger_content": valid_content, "audit_logs": []},
        },
        headers=headers,
    )
    assert res_unsigned.status_code == 403

    # 3. Exported snapshot (carries valid server snapshot_hmac) restores cleanly
    exp_res = await async_client.get("/api/v1/system/export-snapshot", headers=headers)
    assert exp_res.status_code == 200
    snap = exp_res.json()
    res_signed = await async_client.post(
        "/api/v1/system/restore-snapshot",
        json={
            "ledger_sha256": snap["manifest"]["ledger_sha256"],
            "snapshot_data": snap,
        },
        headers=headers,
    )
    assert res_signed.status_code == 200
    assert res_signed.json()["success"] is True


def test_path_traversal_validator_blocks_escape_and_system_paths(tmp_path):
    default_ledger = str(tmp_path / "ledger" / "main.beancount")

    for bad_path in [
        "../../etc/passwd",
        "/etc/passwd",
        str(tmp_path / "ledger" / "evil.txt"),
        str(tmp_path / "other_dir" / "other.beancount"),
    ]:
        with pytest.raises(SecurityPolicyException):
            validate_ledger_file_path(bad_path, default_ledger, restrict_to_default_dir=True)

    valid = validate_ledger_file_path(
        str(tmp_path / "ledger" / "archive.beancount"),
        default_ledger,
        restrict_to_default_dir=True,
    )
    assert valid.name == "archive.beancount"


@pytest.mark.asyncio
async def test_horizon_live_ledger_requires_hitl_approval(async_client: AsyncClient, isolated_db):
    session_factory, _ = isolated_db
    valid_content = (
        '2026-01-01 open Assets:Bank:Checking USD\n'
        '2026-01-01 open Expenses:Food USD\n'
        '2026-01-02 * "Test" "Lunch"\n'
        '  Assets:Bank:Checking  -10.00 USD\n'
        '  Expenses:Food         10.00 USD\n'
    )

    # Without approval_task_id -> staged as pending_approval
    res_stage = await async_client.post(
        "/api/v1/horizon/live-ledger",
        json={"raw_content": valid_content},
    )
    assert res_stage.status_code == 200
    stage_data = res_stage.json()
    assert stage_data["ok"] is False
    assert stage_data["status"] == "pending_approval"
    assert "approval_task_id" in stage_data
