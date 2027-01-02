from __future__ import annotations
"""
Security Regression Tests for Medium-Risk Patches:
1. DuckDB SQL injection prevention & strict BacktestRequestDto validation
2. Beancount fallback validator (2-space indentation + multi-currency + directives)
3. Encrypted local LLM vault at rest (SHA256-CTR-HMAC) + MAC tamper detection
4. Horizon .env injection prevention & SSRF validation
5. Gemini API key passed in header (x-goog-api-key), never in URL query string
"""

import json
from unittest.mock import AsyncMock, MagicMock, patch
import pytest
from httpx import AsyncClient

from app.assistant.runtime import OFinanceAssistantRuntime
from app.connectors.horizon_manager import _sanitize_dotenv_value
from app.core.config import decrypt_vault_payload, encrypt_vault_payload, settings
from app.ledger.beancount_bridge import BeancountBridge
from app.quant.backtest_engine import load_ohlcv_data, validate_symbols


def test_quant_symbol_validation_blocks_sql_injection():
    for malicious in [
        "AAPL'); DROP TABLE users;--",
        "AAPL' OR '1'='1",
        "AAPL; SELECT 1",
        "../etc/passwd",
    ]:
        with pytest.raises(ValueError, match="Invalid ticker symbol"):
            validate_symbols([malicious])
        with pytest.raises(ValueError, match="Invalid ticker symbol"):
            load_ohlcv_data([malicious], "2026-01-01", "2026-02-01")

    assert validate_symbols([" aapl ", "brk.b", "msft"]) == ["AAPL", "BRK.B", "MSFT"]


@pytest.mark.asyncio
async def test_quant_backtest_endpoint_rejects_sql_injection_symbol(async_client: AsyncClient):
    from app.core.database import get_db_session
    from app.main import app

    async def _dummy_db():
        yield AsyncMock()

    app.dependency_overrides[get_db_session] = _dummy_db
    try:
        res = await async_client.post(
            "/api/v1/quant/backtest",
            json={
                "strategy_id": "ma_crossover",
                "symbols": ["AAPL' OR '1'='1"],
                "start_date": "2026-01-01",
                "end_date": "2026-02-01",
            },
        )
        assert res.status_code == 422
    finally:
        app.dependency_overrides.pop(get_db_session, None)


def test_fallback_bean_check_supports_spaces_and_multi_currency(tmp_path):
    balanced_ledger = tmp_path / "multi_space.beancount"
    balanced_ledger.write_text(
        '2026-01-01 * "Init"\n'
        '  Assets:Bank:Checking   100.00 USD\n'
        '  Equity:Opening        -100.00 USD\n'
        '  Assets:Bank:BOC        500.00 CNY\n'
        '  Equity:Opening        -500.00 CNY\n',
        encoding="utf-8",
    )
    res_ok = BeancountBridge._fallback_bean_check(balanced_ledger)
    assert res_ok["valid"] is True

    # Cross-currency imbalance (+10 USD, -10 CNY) MUST fail
    imbalanced_ledger = tmp_path / "multi_bad.beancount"
    imbalanced_ledger.write_text(
        '2026-01-01 * "Bad FX"\n'
        '  Assets:Bank:Checking   10.00 USD\n'
        '  Assets:Bank:BOC       -10.00 CNY\n',
        encoding="utf-8",
    )
    res_bad = BeancountBridge._fallback_bean_check(imbalanced_ledger)
    assert res_bad["valid"] is False
    assert any("USD" in err or "CNY" in err for err in res_bad["errors"])


def test_llm_vault_encryption_and_tamper_detection(tmp_path):
    key_path = tmp_path / ".ofinance_vault.key"
    payload = {
        "llm_provider": "Gemini",
        "llm_api_key": "AIzaSySuperSecretVaultKey123",
    }
    encrypted = encrypt_vault_payload(payload, key_path=key_path)
    assert encrypted["v"] == 3
    assert encrypted["alg"] == "AES-256-GCM"
    assert "AIzaSySuperSecretVaultKey123" not in json.dumps(encrypted)

    decrypted = decrypt_vault_payload(encrypted, key_path=key_path)
    assert decrypted["llm_api_key"] == "AIzaSySuperSecretVaultKey123"

    # Tampering with ciphertext must fail authenticated decryption
    tampered = dict(encrypted)
    tampered["ciphertext"] = "AAAA" + tampered["ciphertext"][4:]
    with pytest.raises(ValueError, match="integrity verification failed"):
        decrypt_vault_payload(tampered, key_path=key_path)

    # Plaintext fallback is no longer accepted
    with pytest.raises(ValueError, match="Unsupported or unencrypted"):
        decrypt_vault_payload({"llm_api_key": "plaintext-secret"}, key_path=key_path)


def test_dotenv_sanitizer_blocks_newline_injection():
    with pytest.raises(ValueError):
        _sanitize_dotenv_value('sk-123"\nLD_PRELOAD=/tmp/evil.so\n"')
    assert _sanitize_dotenv_value('val"with\\quote') == 'val\\"with\\\\quote'


@pytest.mark.asyncio
async def test_horizon_config_blocks_ssrf_and_dotenv_injection(async_client: AsyncClient, tmp_path, monkeypatch):
    horizon_dir = tmp_path / "Horizon"
    horizon_dir.mkdir()
    (horizon_dir / "data").mkdir()
    (horizon_dir / "output").mkdir()
    import app.connectors.horizon_manager as hm
    monkeypatch.setattr(hm, "HORIZON_PROJECT_DIR", str(horizon_dir))
    monkeypatch.setattr(hm, "HORIZON_ENV_PATH", horizon_dir / ".env")
    monkeypatch.setattr(hm, "HORIZON_CONFIG_PATH", horizon_dir / "data" / "config.json")
    monkeypatch.setattr(hm, "HORIZON_OUTPUT_DIR", horizon_dir / "output")

    res_ssrf = await async_client.post(
        "/api/v1/horizon/config",
        json={
            "inherit_ofinance_llm": False,
            "api_key": "sk-abc",
            "base_url": "http://169.254.169.254/latest/meta-data",
            "model": "test",
        },
    )
    assert res_ssrf.status_code == 400

    res_inj = await async_client.post(
        "/api/v1/horizon/config",
        json={
            "inherit_ofinance_llm": False,
            "api_key": "sk-abc\nMALICIOUS=1",
            "base_url": "https://api.openai.com/v1",
            "model": "test",
        },
    )
    assert res_inj.status_code == 400


@pytest.mark.asyncio
async def test_gemini_runtime_uses_header_instead_of_query_param(monkeypatch):
    monkeypatch.setattr(settings, "llm_provider", "Gemini")
    monkeypatch.setattr(settings, "gemini_api_key", "AIzaSyHeaderOnlyKey777")
    monkeypatch.setattr(settings, "gemini_model", "gemini-2.5-flash")

    captured = {}

    async def mock_post(url, headers=None, json=None, **kwargs):
        captured["url"] = url
        captured["headers"] = dict(headers or {})
        resp = MagicMock()
        resp.status_code = 200
        resp.json.return_value = {
            "candidates": [{"content": {"parts": [{"text": "ok"}]}}],
            "usageMetadata": {"totalTokenCount": 10},
        }
        return resp

    mock_client = AsyncMock()
    mock_client.post = mock_post
    mock_ctx = AsyncMock()
    mock_ctx.__aenter__.return_value = mock_client
    mock_ctx.__aexit__.return_value = None

    runtime = OFinanceAssistantRuntime()
    with patch("httpx.AsyncClient", return_value=mock_ctx):
        result = await runtime.execute_llm_inference("audit", "check balance")
        assert result["success"] is True
        assert "AIzaSyHeaderOnlyKey777" not in captured["url"]
        assert "?key=" not in captured["url"]
        assert captured["headers"].get("x-goog-api-key") == "AIzaSyHeaderOnlyKey777"
