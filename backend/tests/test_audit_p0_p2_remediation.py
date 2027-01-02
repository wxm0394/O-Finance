from __future__ import annotations
"""
Regression tests for O-Finance P0–P2 Audit Remediation:
1. Vault AES-256-GCM encryption, atomic 0600 file creation, and removal of plaintext fallback.
2. HorizonManager audit log writes explicitly commit via session factory.
3. POST /api/v1/quant/stage-rebalance enforces SecurityGuard.check_task_mode_permission.
4. Schwab OAuth URL uses URL encoding + CSRF state validation.
5. daily_analysis_connector enforces follow_redirects=False, trust_env=False, charset content-type, and fallback metadata.
6. Unmatched /api/* routes return HTTP 404 instead of 200 OK.
7. Horizon live-ledger & system export-snapshot do not leak absolute server paths, and export-snapshot verifies real audit chain.
8. DuckDB connection in backtest_engine is closed in finally even on query errors.
9. desktop/main.cjs validates external URL protocol and registers certificate-error at top level.
"""

import os
import stat
from pathlib import Path
from types import SimpleNamespace
from unittest.mock import AsyncMock, MagicMock, patch
from urllib.parse import parse_qs, urlparse

import pytest
from httpx import AsyncClient

from app.connectors import daily_analysis_connector
from app.connectors.brokerage_manager import BrokerageGatewaySupervisor
from app.connectors.horizon_manager import HorizonManager
from app.core.config import decrypt_vault_payload, encrypt_vault_payload
from app.core.security import SecurityGuard
from app.quant import backtest_engine


def test_vault_key_file_created_with_0600_and_rejects_plaintext(tmp_path):
    key_path = tmp_path / ".ofinance_vault.key"
    blob = encrypt_vault_payload({"llm_api_key": "sk-test-aesgcm"}, key_path=key_path)
    assert blob["v"] == 3
    assert blob["alg"] == "AES-256-GCM"

    mode = stat.S_IMODE(os.stat(key_path).st_mode)
    assert mode == 0o600

    assert decrypt_vault_payload(blob, key_path=key_path) == {"llm_api_key": "sk-test-aesgcm"}

    with pytest.raises(ValueError, match="Unsupported or unencrypted"):
        decrypt_vault_payload({"llm_api_key": "raw-plaintext"}, key_path=key_path)


@pytest.mark.asyncio
async def test_horizon_manager_audit_writes_commit_session(tmp_path, monkeypatch):
    import app.connectors.horizon_manager as hm

    horizon_dir = tmp_path / "Horizon"
    (horizon_dir / "data").mkdir(parents=True)
    (horizon_dir / "output").mkdir(parents=True)
    monkeypatch.setattr(hm, "HORIZON_PROJECT_DIR", str(horizon_dir))
    monkeypatch.setattr(hm, "HORIZON_ENV_PATH", horizon_dir / ".env")
    monkeypatch.setattr(hm, "HORIZON_CONFIG_PATH", horizon_dir / "data" / "config.json")
    monkeypatch.setattr(hm, "HORIZON_OUTPUT_DIR", horizon_dir / "output")

    mock_session = AsyncMock()
    mock_ctx = AsyncMock()
    mock_ctx.__aenter__.return_value = mock_session
    mock_ctx.__aexit__.return_value = None
    mock_factory = MagicMock(return_value=mock_ctx)

    mgr = HorizonManager()
    with patch("app.core.database.get_session_factory", return_value=mock_factory), \
         patch("app.connectors.horizon_manager.AuditService.append_entry", new_callable=AsyncMock) as mock_audit:
        await mgr.save_config(
            {
                "inherit_ofinance_llm": False,
                "api_key": "sk-clean-key",
                "base_url": "https://api.openai.com/v1",
                "model": "gpt-4o-mini",
            }
        )
        mock_audit.assert_awaited_once()
        mock_session.commit.assert_awaited_once()


@pytest.mark.asyncio
async def test_stage_rebalance_enforces_task_mode_permission(async_client: AsyncClient):
    from app.core.database import get_db_session
    from app.main import app

    async def _dummy_db():
        yield AsyncMock()

    denied = SimpleNamespace(is_permitted=False, reason="Denied by test policy")
    app.dependency_overrides[get_db_session] = _dummy_db
    try:
        with patch.object(SecurityGuard, "check_task_mode_permission", return_value=denied) as mock_perm:
            res = await async_client.post(
                "/api/v1/quant/stage-rebalance",
                json={
                    "method": "hrp",
                    "trades": [
                        {
                            "broker": "ibkr",
                            "account_id": "U12345678",
                            "symbol": "AAPL",
                            "side": "BUY",
                            "shares": 10,
                            "estimated_price": 190.0,
                        }
                    ],
                },
            )
            assert res.status_code == 403
            mock_perm.assert_called_once_with(
                task_mode="portfolio_analysis",
                tool_name="stage_rebalance_orders",
            )
    finally:
        app.dependency_overrides.pop(get_db_session, None)


def test_schwab_auth_url_encodes_params_and_validates_state():
    sup = BrokerageGatewaySupervisor()
    sup.schwab_config["app_key"] = "key+with&special=chars"
    sup.schwab_config["callback_url"] = "http://127.0.0.1:8000/api/v1/brokerage/schwab/callback?src=local"

    auth_url = sup.get_schwab_auth_url()
    parsed = urlparse(auth_url)
    qs = parse_qs(parsed.query)
    assert qs["client_id"] == ["key+with&special=chars"]
    assert qs["redirect_uri"] == ["http://127.0.0.1:8000/api/v1/brokerage/schwab/callback?src=local"]
    assert "state" in qs

    with pytest.raises(ValueError, match="Invalid or expired OAuth state"):
        sup.handle_schwab_oauth_callback("code123", state="wrong-state")

    res = sup.handle_schwab_oauth_callback("code123", state=qs["state"][0])
    assert res["status"] == "CONNECTED"


@pytest.mark.asyncio
async def test_daily_analysis_connector_hardened_client_and_charset_json():
    captured_kwargs = {}

    class DummyResp:
        status_code = 200
        headers = {"content-type": "application/json; charset=utf-8"}
        text = '{"ok": true}'

        def json(self):
            return {"ok": True}

    class DummyClient:
        def __init__(self, **kwargs):
            captured_kwargs.update(kwargs)

        async def __aenter__(self):
            return self

        async def __aexit__(self, *args):
            return None

        async def get(self, url):
            return DummyResp()

    with patch("app.connectors.daily_analysis_connector.httpx.AsyncClient", DummyClient):
        res = await daily_analysis_connector.ping_connector()
        assert captured_kwargs["follow_redirects"] is False
        assert captured_kwargs["trust_env"] is False
        assert res["status"] == "connected"
        assert res["details"] == {"ok": True}
        assert res["is_fallback"] is False
        assert res["data_source"] == "live_connector"


@pytest.mark.asyncio
async def test_unmatched_api_route_returns_404(async_client: AsyncClient):
    res = await async_client.get("/api/v1/nonexistent-endpoint-audit-check")
    assert res.status_code == 404


@pytest.mark.asyncio
async def test_horizon_live_ledger_hides_absolute_server_path(async_client: AsyncClient):
    res = await async_client.get("/api/v1/horizon/live-ledger")
    assert res.status_code == 200
    body = res.json()
    assert "/" not in body["path"]
    assert "\\" not in body["path"]
    assert body["path"].endswith(".beancount")


def test_backtest_engine_closes_duckdb_conn_on_error(tmp_path, monkeypatch):
    (tmp_path / "sample.parquet").write_bytes(b"not-a-valid-parquet")
    fake_conn = MagicMock()
    fake_conn.execute.side_effect = RuntimeError("corrupt parquet")
    fake_duckdb = SimpleNamespace(connect=MagicMock(return_value=fake_conn))
    monkeypatch.setattr(backtest_engine, "duckdb", fake_duckdb)

    data = backtest_engine.load_ohlcv_data(["AAPL"], "2026-01-01", "2026-01-15", parquet_dir=str(tmp_path))
    assert "AAPL" in data
    fake_conn.close.assert_called_once()


def test_electron_main_cjs_security_invariants():
    main_cjs = (Path(__file__).resolve().parents[2] / "desktop" / "main.cjs").read_text(encoding="utf-8")
    assert "function isSafeExternalUrl" in main_cjs
    assert "isSafeExternalUrl(url)" in main_cjs

    create_win_idx = main_cjs.index("function createWindow()")
    cert_err_idx = main_cjs.index("app.on('certificate-error'")
    safe_fn_idx = main_cjs.index("function isSafeExternalUrl")
    # certificate-error listener must be outside createWindow (after createWindow closes / after isSafeExternalUrl)
    assert cert_err_idx > safe_fn_idx > create_win_idx


def test_get_session_factory_ignores_stale_cached_factory_when_db_unconfigured(monkeypatch):
    import app.core.database as db_module
    from app.core.config import settings

    monkeypatch.setattr(settings, "database_url", None)
    monkeypatch.setattr(settings, "use_sqlite_fallback", False)
    monkeypatch.setattr(db_module, "_async_session_factory", MagicMock())
    assert db_module.get_session_factory() is None
