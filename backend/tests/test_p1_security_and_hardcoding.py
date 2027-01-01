"""
Unit tests for P1 backend security & hardcoding remediation:
1. Unified SSRF validation with private-network opt-in (RFC1918 + Tailscale CGNAT)
   while strictly blocking cloud metadata / link-local / embedded credentials.
2. system_portable export_snapshot awaiting init_db_schema_async and verifying real
   audit hash chain integrity (not Beancount validity).
3. Persistent vault directory resolution via OFINANCE_VAULT_DIR with 0600 permissions.
4. Removal of hardcoded proxies, personal ledger paths, and personal tickers in
   horizon.py, horizon_manager.py, and helix_harness.py.
"""

import stat
from pathlib import Path

import pytest
from httpx import ASGITransport, AsyncClient
from sqlalchemy import text

from app.api.v1 import horizon as horizon_api
from app.connectors import horizon_manager as hm_module
from app.core import config as config_module
from app.core import database as db_module
from app.core.helix_harness import (
    DEFAULT_PORTFOLIO_TICKERS,
    get_configured_portfolio_tickers,
    slice_beancount_context,
)
from app.core.security import (
    SecurityPolicyException,
    is_private_llm_endpoints_allowed,
    validate_outbound_url,
)
from app.core.security_middleware import SecurityPolicyError, validate_outbound_llm_url
from app.main import app
from app.services.audit_service import AuditService


def test_unified_ssrf_private_net_opt_in_and_metadata_blocks(monkeypatch):
    # Default: private LAN, Tailscale CGNAT, and loopback are blocked
    for blocked in [
        "http://192.168.1.50:8080/v1",
        "http://10.0.0.8:11434/v1",
        "http://100.107.4.47:8080/v1",
        "http://127.0.0.1:11434/v1",
        "http://service.internal/v1",
    ]:
        with pytest.raises(SecurityPolicyException):
            validate_outbound_url(blocked, allow_loopback=False, allow_private=False)

    # Opt-in allow_private=True permits LAN, Tailscale CGNAT, and loopback
    assert (
        validate_outbound_url("http://192.168.1.50:8080/v1", allow_private=True)
        == "http://192.168.1.50:8080/v1"
    )
    assert (
        validate_outbound_url("http://100.107.4.47:8080/v1", allow_private=True)
        == "http://100.107.4.47:8080/v1"
    )
    assert (
        validate_outbound_url("http://127.0.0.1:11434/v1", allow_private=True)
        == "http://127.0.0.1:11434/v1"
    )

    # Even with allow_private=True, cloud metadata, link-local, *.internal, and embedded creds stay blocked
    for always_blocked in [
        "http://169.254.169.254/latest/meta-data/",
        "http://169.254.10.20/v1",
        "http://100.100.100.200/latest/meta-data/",
        "http://metadata.google.internal/computeMetadata/v1/",
        "http://secret.internal/v1",
        "http://user:pass@192.168.1.50:8080/v1",
    ]:
        with pytest.raises(SecurityPolicyException):
            validate_outbound_url(always_blocked, allow_loopback=True, allow_private=True)
        with pytest.raises(SecurityPolicyError):
            validate_outbound_llm_url(always_blocked, allow_private=True)

    # Compatibility wrapper delegates and strips trailing slash
    assert (
        validate_outbound_llm_url("http://100.107.4.47:8080/v1/", allow_private=True)
        == "http://100.107.4.47:8080/v1"
    )

    monkeypatch.setenv("ALLOW_PRIVATE_LLM_ENDPOINTS", "true")
    assert is_private_llm_endpoints_allowed() is True
    monkeypatch.setenv("ALLOW_PRIVATE_LLM_ENDPOINTS", "false")
    assert is_private_llm_endpoints_allowed() is False


@pytest.mark.asyncio
async def test_export_snapshot_awaits_schema_and_detects_tampered_audit_chain(tmp_path, monkeypatch):
    # Prepare a valid Beancount ledger
    ledger_file = tmp_path / "main.beancount"
    ledger_file.write_text(
        '2026-01-01 open Assets:Bank:Checking USD\n'
        '2026-01-01 open Equity:Opening-Balances USD\n'
        '2026-01-02 * "Opening"\n'
        '  Assets:Bank:Checking  1000.00 USD\n'
        '  Equity:Opening-Balances  -1000.00 USD\n',
        encoding="utf-8",
    )

    sqlite_file = tmp_path / "nested_db" / "portable.db"
    monkeypatch.setattr(config_module.settings, "beancount_file_path", str(ledger_file))
    monkeypatch.setattr(config_module.settings, "database_url", None)
    monkeypatch.setattr(config_module.settings, "use_sqlite_fallback", True)
    monkeypatch.setattr(config_module.settings, "sqlite_db_path", str(sqlite_file))

    old_engine = db_module._async_engine
    old_factory = db_module._async_session_factory
    db_module._async_engine = None
    db_module._async_session_factory = None

    try:
        # 1. Awaiting init_db_schema_async must create parent dir + tables immediately
        await db_module.init_db_schema_async()
        assert sqlite_file.exists()

        factory = db_module.get_session_factory()
        assert factory is not None

        # Append two valid chained audit records
        async with factory() as session:
            await AuditService.append_entry(
                session=session,
                category="System",
                actor="Test",
                action="INIT",
                target="ledger",
            )
            entry2 = await AuditService.append_entry(
                session=session,
                category="System",
                actor="Test",
                action="CHECK",
                target="ledger",
            )
            await session.commit()
            tamper_id = entry2.id

        async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as client:
            resp_ok = await client.get("/api/v1/system/export-snapshot")
            assert resp_ok.status_code == 200
            assert resp_ok.json()["manifest"]["audit_chain_verified"] is True

            # 2. Tamper directly via raw SQL while Beancount ledger remains valid
            async with factory() as session:
                await session.execute(
                    text("UPDATE audit_logs SET action = 'TAMPERED_ACTION' WHERE id = :id"),
                    {"id": tamper_id},
                )
                await session.commit()

            resp_tampered = await client.get("/api/v1/system/export-snapshot")
            assert resp_tampered.status_code == 200
            assert resp_tampered.json()["manifest"]["audit_chain_verified"] is False
    finally:
        if db_module._async_engine is not None:
            await db_module._async_engine.dispose()
        db_module._async_engine = old_engine
        db_module._async_session_factory = old_factory


def test_vault_paths_honor_ofinance_vault_dir_and_permissions(tmp_path, monkeypatch):
    vault_dir = tmp_path / "persistent_vault"
    monkeypatch.setenv("OFINANCE_VAULT_DIR", str(vault_dir))

    assert config_module.get_vault_dir() == vault_dir
    assert config_module.get_vault_key_path() == vault_dir / ".ofinance_vault.key"
    assert config_module.get_llm_vault_path() == vault_dir / ".ofinance_llm_vault.json"
    assert config_module.get_api_token_path() == vault_dir / ".ofinance_api_token"

    blob = config_module.encrypt_vault_payload({"llm_api_key": "sk-test-123"})
    key_file = vault_dir / ".ofinance_vault.key"
    assert key_file.exists()
    assert stat.S_IMODE(key_file.stat().st_mode) == 0o600
    assert config_module.decrypt_vault_payload(blob) == {"llm_api_key": "sk-test-123"}

    compose_text = (Path(__file__).resolve().parents[2] / "docker-compose.prod.yml").read_text(encoding="utf-8")
    assert 'OFINANCE_VAULT_DIR: "/app/data"' in compose_text


@pytest.mark.asyncio
async def test_horizon_and_helix_no_hardcoded_proxy_path_or_personal_tickers(tmp_path, monkeypatch):
    # Horizon request models must not hardcode 127.0.0.1:7897
    req_cfg = horizon_api.HorizonSaveConfigRequest()
    assert req_cfg.http_proxy == ""
    req_live = horizon_api.LiveLLMActionRequest(action="probe")
    assert req_live.proxy_url == ""

    # Horizon ledger path must follow settings.beancount_file_path
    custom_ledger = tmp_path / "custom_ledger.beancount"
    custom_ledger.write_text("", encoding="utf-8")
    monkeypatch.setattr(config_module.settings, "beancount_file_path", str(custom_ledger))
    assert horizon_api._resolve_ledger_path() == custom_ledger.resolve()

    # HorizonManager must not write hardcoded proxy when env is unset, and must allow private LLM when opted in
    monkeypatch.delenv("HORIZON_HTTP_PROXY", raising=False)
    monkeypatch.delenv("HTTP_PROXY", raising=False)
    monkeypatch.delenv("HTTPS_PROXY", raising=False)
    monkeypatch.setenv("ALLOW_PRIVATE_LLM_ENDPOINTS", "true")

    horizon_dir = tmp_path / "horizon"
    monkeypatch.setattr(hm_module, "HORIZON_PROJECT_DIR", str(horizon_dir))
    monkeypatch.setattr(hm_module, "HORIZON_ENV_PATH", horizon_dir / ".env")
    monkeypatch.setattr(hm_module, "HORIZON_CONFIG_PATH", horizon_dir / "data" / "config.json")
    monkeypatch.setattr(hm_module, "HORIZON_OUTPUT_DIR", horizon_dir / "output")

    await hm_module.horizon_manager.save_config(
        {
            "inherit_ofinance_llm": False,
            "base_url": "http://100.107.4.47:8080/v1",
            "api_key": "sk-tailscale",
            "model": "qwen2.5",
        }
    )
    env_text = (horizon_dir / ".env").read_text(encoding="utf-8")
    assert "127.0.0.1:7897" not in env_text
    assert 'OPENAI_BASE_URL="http://100.107.4.47:8080/v1"' in env_text
    assert hm_module.horizon_manager.get_status()["config"]["http_proxy"] == ""

    # HelixHarness must not expose hardcoded personal holdings like 600036.SH
    assert DEFAULT_PORTFOLIO_TICKERS == []
    monkeypatch.delenv("OFINANCE_PORTFOLIO_TICKERS", raising=False)
    assert get_configured_portfolio_tickers() == []

    cash_only_ledger = tmp_path / "cash_only.beancount"
    cash_only_ledger.write_text(
        '2026-01-01 * "Deposit"\n'
        '  Assets:Bank:Checking  5,000.00 USD\n'
        '  Income:Salary  -5,000.00 USD\n',
        encoding="utf-8",
    )
    sliced = slice_beancount_context(cash_only_ledger)
    assert "600036.SH" not in sliced
    assert "无非现金标的持仓" in sliced

    monkeypatch.setenv("OFINANCE_PORTFOLIO_TICKERS", "AAPL,QQQ")
    sliced_with_env = slice_beancount_context(cash_only_ledger)
    assert "AAPL, QQQ" in sliced_with_env
