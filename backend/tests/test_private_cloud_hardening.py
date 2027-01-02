from __future__ import annotations

import base64
import pytest
from httpx import AsyncClient

from app.core.config import settings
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


@pytest.mark.asyncio
async def test_production_private_cloud_auth_unified_without_split_brain(
    async_client: AsyncClient, monkeypatch
):
    """
    Regression test for P0 auth split-brain:
    In APP_ENV=production with docker-compose.prod.yml (Basic Auth and/or OFINANCE_ACCESS_TOKEN,
    no OFINANCE_API_TOKEN), authenticated requests must pass BOTH SecurityHardeningMiddleware
    and require_api_auth without triggering a spurious 401.
    """
    monkeypatch.setattr(settings, "app_env", "production")
    monkeypatch.setattr(settings, "require_api_auth", True)
    monkeypatch.setattr(settings, "api_auth_token", None)
    monkeypatch.delenv("OFINANCE_API_TOKEN", raising=False)
    monkeypatch.setenv("OFINANCE_BASIC_AUTH_USER", "wxm0394")
    monkeypatch.setenv("OFINANCE_BASIC_AUTH_PASS", "prod-secret-pass")
    monkeypatch.setenv("OFINANCE_ACCESS_TOKEN", "prod-access-tok-123")

    # 1. Unauthenticated fails closed with 401
    unauth = await async_client.get("/api/v1/quant/strategies")
    assert unauth.status_code == 401

    # 2. HTTP Basic Auth passes both middleware and require_api_auth
    b64_cred = base64.b64encode(b"wxm0394:prod-secret-pass").decode("ascii")
    basic_resp = await async_client.get(
        "/api/v1/quant/strategies",
        headers={"Authorization": f"Basic {b64_cred}"},
    )
    assert basic_resp.status_code == 200

    # 3. OFINANCE_ACCESS_TOKEN works via both Bearer and X-OFinance-Token
    bearer_resp = await async_client.get(
        "/api/v1/quant/strategies",
        headers={"Authorization": "Bearer prod-access-tok-123"},
    )
    assert bearer_resp.status_code == 200

    header_resp = await async_client.get(
        "/api/v1/quant/strategies",
        headers={"X-OFinance-Token": "prod-access-tok-123"},
    )
    assert header_resp.status_code == 200

    # 4. Wrong credentials are rejected with 401
    bad_cred = base64.b64encode(b"wxm0394:wrong-pass").decode("ascii")
    bad_resp = await async_client.get(
        "/api/v1/quant/strategies",
        headers={"Authorization": f"Basic {bad_cred}"},
    )
    assert bad_resp.status_code == 401


@pytest.mark.asyncio
async def test_production_without_private_cloud_gate_remains_fail_closed(
    async_client: AsyncClient, monkeypatch
):
    """When Basic Auth & Access Token are unset in production, require_api_auth still fails closed."""
    monkeypatch.setattr(settings, "app_env", "production")
    monkeypatch.setattr(settings, "require_api_auth", True)
    monkeypatch.setattr(settings, "api_auth_token", "explicit-prod-api-token")
    monkeypatch.delenv("OFINANCE_BASIC_AUTH_USER", raising=False)
    monkeypatch.delenv("OFINANCE_BASIC_AUTH_PASS", raising=False)
    monkeypatch.delenv("OFINANCE_ACCESS_TOKEN", raising=False)

    unauth = await async_client.get("/api/v1/quant/strategies")
    assert unauth.status_code == 401

    ok = await async_client.get(
        "/api/v1/quant/strategies",
        headers={"Authorization": "Bearer explicit-prod-api-token"},
    )
    assert ok.status_code == 200


def test_validate_outbound_llm_url_dns_resolution_blocks_ssrf_rebinding(monkeypatch):
    import socket
    from app.core.security_middleware import SecurityPolicyError

    def _fake_addrinfo(ip: str, family=socket.AF_INET):
        return [(family, socket.SOCK_STREAM, 6, "", (ip, 0))]

    # Public IP passes
    monkeypatch.setattr(socket, "getaddrinfo", lambda host, port: _fake_addrinfo("93.184.216.34"))
    assert validate_outbound_llm_url("https://llm.example.com/v1") == "https://llm.example.com/v1"

    # Private / loopback DNS resolution blocked when allow_private=False, allowed when True
    monkeypatch.setattr(socket, "getaddrinfo", lambda host, port: _fake_addrinfo("10.0.0.5"))
    with pytest.raises(SecurityPolicyError):
        validate_outbound_llm_url("https://rebind.example.com/v1", allow_private=False)
    assert validate_outbound_llm_url("https://rebind.example.com/v1", allow_private=True) == "https://rebind.example.com/v1"

    monkeypatch.setattr(socket, "getaddrinfo", lambda host, port: _fake_addrinfo("127.0.0.1"))
    with pytest.raises(SecurityPolicyError):
        validate_outbound_llm_url("https://loopback.example.com/v1", allow_private=False)

    # Link-local / cloud metadata IP blocked even when allow_private=True
    monkeypatch.setattr(socket, "getaddrinfo", lambda host, port: _fake_addrinfo("169.254.169.254"))
    with pytest.raises(SecurityPolicyError):
        validate_outbound_llm_url("https://meta.example.com/v1", allow_private=True)

    # IPv4-mapped IPv6 metadata IP blocked even when allow_private=True
    monkeypatch.setattr(
        socket,
        "getaddrinfo",
        lambda host, port: _fake_addrinfo("::ffff:169.254.169.254", family=socket.AF_INET6),
    )
    with pytest.raises(SecurityPolicyError):
        validate_outbound_llm_url("https://meta6.example.com/v1", allow_private=True)
