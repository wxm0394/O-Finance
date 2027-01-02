"""
O-Finance Defensive Security Hardening Module
Provides:
1. Optional constant-time HTTP Basic Auth / Bearer Token gate for Private Cloud deployment.
2. Standard HTTP security response headers (nosniff, DENY framing, no-referrer, no-store on API).
3. Outbound LLM URL SSRF validator (blocks cloud metadata & link-local IPs, optional private-net opt-in).
4. .env value sanitizer (prevents newline / quote injection).
5. Strict ticker symbol validator (prevents SQL injection in DuckDB queries).
"""

from __future__ import annotations

import base64
import hmac
import ipaddress
import socket
import os
import re
from typing import Iterable, List, Optional, Tuple
from urllib.parse import urlparse

from fastapi import Request
from fastapi.responses import JSONResponse, Response
from starlette.middleware.base import BaseHTTPMiddleware

TICKER_PATTERN = re.compile(r"^[A-Za-z0-9._^-]{1,16}$")

BLOCKED_METADATA_HOSTS = {
    "169.254.169.254",
    "169.254.170.2",
    "metadata.google.internal",
    "metadata.goog",
    "metadata",
    "100.100.100.200",  # Alibaba Cloud metadata
}


class SecurityPolicyError(Exception):
    """Raised when an input violates O-Finance defensive security policies."""


def sanitize_env_value(value: str) -> str:
    """Strips newlines, quotes, and null bytes to prevent .env variable injection."""
    if not value:
        return ""
    return value.replace("\r", "").replace("\n", "").replace("\x00", "").replace('"', "").replace("'", "").strip()


def validate_ticker_symbols(symbols: Iterable[str]) -> List[str]:
    """Validates and normalizes ticker symbols before passing into SQL/DuckDB queries."""
    cleaned: List[str] = []
    for sym in symbols:
        s = str(sym or "").strip()
        if not TICKER_PATTERN.match(s):
            raise SecurityPolicyError(f"Invalid ticker symbol '{s}'. Only [A-Za-z0-9._^-] up to 16 chars permitted.")
        cleaned.append(s)
    return cleaned


def validate_outbound_llm_url(url: str, allow_private: bool = False) -> str:
    """
    Validates outbound LLM gateway URLs against SSRF attacks:
    - Restricts scheme to http/https.
    - Always blocks cloud metadata endpoints & link-local addresses (169.254.0.0/16, fe80::/10).
    - Blocks loopback/private/CGNAT IPs unless allow_private=True (for local Ollama / Tailscale gateways).
    """
    if not url or not url.strip():
        raise SecurityPolicyError("Outbound LLM base_url cannot be empty.")

    cleaned = url.strip()
    parsed = urlparse(cleaned)
    if parsed.scheme not in ("http", "https"):
        raise SecurityPolicyError(f"Invalid URL scheme '{parsed.scheme}'. Only http/https allowed.")

    hostname = (parsed.hostname or "").strip().lower()
    if not hostname:
        raise SecurityPolicyError("Invalid URL: missing hostname.")

    if hostname in BLOCKED_METADATA_HOSTS or hostname.endswith(".internal"):
        raise SecurityPolicyError(f"SSRF Protection: access to metadata/internal host '{hostname}' is blocked.")

    def _check_ip(ip_obj: ipaddress.IPv4Address | ipaddress.IPv6Address, label: str) -> None:
        # Unwrap IPv4-mapped IPv6 addresses (e.g. ::ffff:169.254.169.254)
        if isinstance(ip_obj, ipaddress.IPv6Address) and ip_obj.ipv4_mapped is not None:
            ip_obj = ip_obj.ipv4_mapped
        if ip_obj.is_link_local or ip_obj.is_multicast or ip_obj.is_unspecified:
            raise SecurityPolicyError(f"SSRF Protection: link-local/special IP '{label}' is blocked.")
        if not allow_private and (ip_obj.is_private or ip_obj.is_loopback or ip_obj.is_reserved):
            raise SecurityPolicyError(
                f"SSRF Protection: private/loopback IP '{label}' is blocked "
                "(set ALLOW_PRIVATE_LLM_ENDPOINTS=true to allow local/Tailscale gateways)."
            )

    try:
        ip = ipaddress.ip_address(hostname)
        _check_ip(ip, hostname)
    except ValueError:
        # Hostname is a DNS name rather than literal IP
        if not allow_private and hostname in ("localhost", "localhost.localdomain"):
            raise SecurityPolicyError(
                "SSRF Protection: localhost LLM endpoint is blocked "
                "(set ALLOW_PRIVATE_LLM_ENDPOINTS=true to allow local Ollama/Switchyard)."
            )
        try:
            addr_info = socket.getaddrinfo(hostname, None)
            for entry in addr_info:
                ip_str = entry[4][0].split("%", 1)[0]
                resolved_ip = ipaddress.ip_address(ip_str)
                _check_ip(resolved_ip, f"{hostname} -> {ip_str}")
        except socket.gaierror:
            # DNS unreachable (e.g., offline environment); literal & hostname rules already enforced.
            pass

    return cleaned.rstrip("/")


def _verify_auth_headers(request: Request) -> Tuple[bool, Optional[str]]:
    """
    Checks optional OFINANCE_ACCESS_TOKEN, OFINANCE_API_TOKEN, and/or OFINANCE_BASIC_AUTH_USER+PASS.
    Returns (allowed, auth_method):
    - If no private-cloud gate (Basic Auth or Access Token) is configured, returns (True, None)
      so downstream `require_api_auth` handles API token enforcement.
    - If a private-cloud gate is configured and credentials match, returns (True, method).
    - If a private-cloud gate is configured and credentials fail, returns (False, None).
    """
    access_token = os.getenv("OFINANCE_ACCESS_TOKEN", "").strip()
    api_token = os.getenv("OFINANCE_API_TOKEN", "").strip()
    basic_user = os.getenv("OFINANCE_BASIC_AUTH_USER", "").strip()
    basic_pass = os.getenv("OFINANCE_BASIC_AUTH_PASS", "").strip()

    private_cloud_gate_enabled = bool(access_token or (basic_user and basic_pass))
    if not private_cloud_gate_enabled:
        return True, None

    # 1. Check X-OFinance-Token or Authorization: Bearer <token> against configured tokens
    candidate_tokens = [
        ("access_token", access_token),
        ("api_token", api_token),
    ]
    header_token = request.headers.get("x-ofinance-token", "").strip()
    auth_hdr = request.headers.get("authorization", "")
    bearer_val = auth_hdr[7:].strip() if auth_hdr.lower().startswith("bearer ") else ""

    for method, expected in candidate_tokens:
        if not expected:
            continue
        if header_token and hmac.compare_digest(header_token, expected):
            return True, method
        if bearer_val and hmac.compare_digest(bearer_val, expected):
            return True, method

    # 2. Check HTTP Basic Auth
    if basic_user and basic_pass and auth_hdr.lower().startswith("basic "):
        try:
            decoded = base64.b64decode(auth_hdr[6:].strip()).decode("utf-8")
            req_user, sep, req_pass = decoded.partition(":")
            if sep and hmac.compare_digest(req_user, basic_user) and hmac.compare_digest(req_pass, basic_pass):
                return True, "basic"
        except Exception:
            return False, None

    return False, None


class SecurityHardeningMiddleware(BaseHTTPMiddleware):
    """Enforces optional private-cloud authentication and attaches defensive HTTP security headers."""

    async def dispatch(self, request: Request, call_next) -> Response:
        request.state.private_cloud_authenticated = False
        request.state.authenticated_via = None

        # Allow container healthcheck without credentials
        if request.url.path != "/healthz" and request.method != "OPTIONS":
            allowed, auth_method = _verify_auth_headers(request)
            if not allowed:
                basic_enabled = bool(
                    os.getenv("OFINANCE_BASIC_AUTH_USER", "").strip()
                    and os.getenv("OFINANCE_BASIC_AUTH_PASS", "").strip()
                )
                headers = {"WWW-Authenticate": 'Basic realm="O-Finance Private Financial OS"'} if basic_enabled else {}
                return JSONResponse(
                    status_code=401,
                    content={"detail": "Authentication required for O-Finance Private Cloud."},
                    headers=headers,
                )
            if auth_method is not None:
                request.state.private_cloud_authenticated = True
                request.state.authenticated_via = auth_method

        response = await call_next(request)
        response.headers.setdefault("X-Content-Type-Options", "nosniff")
        response.headers.setdefault("X-Frame-Options", "DENY")
        response.headers.setdefault("Referrer-Policy", "no-referrer")
        response.headers.setdefault("Permissions-Policy", "camera=(), microphone=(), geolocation=()")
        if request.url.path.startswith("/api/"):
            response.headers.setdefault("Cache-Control", "no-store")
        return response
