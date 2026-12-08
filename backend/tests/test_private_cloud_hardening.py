from __future__ import annotations

import base64
import pytest
from httpx import AsyncClient

from app.core.security_middleware import (
    validate_outbound_llm_url,
    sanitize_env_value,
    validate_ticker_symbols,
    SecurityPolicyError,
)


def test_security_ssrf_and_input_sanitization():
    """Verify outbound URL policy blocks link-local & private IPs, and sanitizers strip invalid characters."""
    assert validate_outbound_llm_url("https://api.openai.com/v1/") == "https://api.openai.com/v1"

    # Link-local address is always blocked even when allow_private=True
    with pytest.raises(SecurityPolicyError, match="SSRF Protection"):
        validate_outbound_llm_url("http://169.254.10.20/v1", allow_private=True)

    # Private RFC1918 address blocked by default, allowed when opted-in
    with pytest.raises(SecurityPolicyError, match="SSRF Protection"):
        validate_outbound_llm_url("http://192.168.71.200:8006/api2", allow_private=False)
    assert validate_outbound_llm_url("http://127.0.0.1:11434/v1", allow_private=True) == "http://127.0.0.1:11434/v1"

    # .env newline & quote sanitization
    multiline_val = 'sk-abc123"\nSECOND_LINE=1\r\n'
    assert "\n" not in sanitize_env_value(multiline_val)
    assert '"' not in sanitize_env_value(multiline_val)

    # Ticker symbol allowlist rejects malformed characters
    assert validate_ticker_symbols(["NVDA", "600036.SH", "^GSPC"]) == ["NVDA", "600036.SH", "^GSPC"]
    with pytest.raises(SecurityPolicyError, match="Invalid ticker symbol"):
        validate_ticker_symbols(["NVDA;invalid"])


@pytest.mark.asyncio
async def test_private_cloud_auth_gate_and_security_headers(async_client: AsyncClient, monkeypatch):
    """Verify optional Basic Auth / Bearer Token gate protects API while allowing /healthz and setting headers."""
    monkeypatch.setenv("OFINANCE_BASIC_AUTH_USER", "wxm0394")
    monkeypatch.setenv("OFINANCE_BASIC_AUTH_PASS", "test-pass-12345")
    monkeypatch.setenv("OFINANCE_ACCESS_TOKEN", "tok-999-test")

    # 1. /healthz remains reachable for container healthchecks & returns security headers
    h_resp = await async_client.get("/healthz")
    assert h_resp.status_code == 200
    assert h_resp.headers.get("x-content-type-options") == "nosniff"
    assert h_resp.headers.get("x-frame-options") == "DENY"

    # 2. Unauthenticated API request must be rejected with 401
    unauth = await async_client.get("/api/v1/quant/strategies")
    assert unauth.status_code == 401
    assert "Basic" in unauth.headers.get("www-authenticate", "")

    # 3. Valid Bearer Token succeeds & sets Cache-Control: no-store
    tok_resp = await async_client.get(
        "/api/v1/quant/strategies",
        headers={"Authorization": "Bearer tok-999-test"},
    )
    assert tok_resp.status_code == 200
    assert tok_resp.headers.get("cache-control") == "no-store"

    # 4. Valid HTTP Basic Auth succeeds
    b64_cred = base64.b64encode(b"wxm0394:test-pass-12345").decode("ascii")
    basic_resp = await async_client.get(
        "/api/v1/quant/strategies",
        headers={"Authorization": f"Basic {b64_cred}"},
    )
    assert basic_resp.status_code == 200
