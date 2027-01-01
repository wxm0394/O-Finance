"""
O-Finance API Authentication Dependency
Enforces Bearer / X-OFinance-Token authentication across all /api/v1/* endpoints,
and honors verified Private Cloud gate credentials from SecurityHardeningMiddleware.
"""

import hmac
from typing import Optional
from fastapi import HTTPException, Request, status

from app.core.config import settings


def extract_api_token(request: Request) -> Optional[str]:
    """Extracts token from Authorization: Bearer <token> or X-OFinance-Token header."""
    auth_header = request.headers.get("authorization")
    if auth_header:
        parts = auth_header.strip().split(None, 1)
        if len(parts) == 2 and parts[0].lower() == "bearer" and parts[1].strip():
            return parts[1].strip()

    custom_header = request.headers.get("x-ofinance-token")
    if custom_header and custom_header.strip():
        return custom_header.strip()

    return None


async def require_api_auth(request: Request) -> str:
    """
    Fail-closed API authentication guard.
    - If SecurityHardeningMiddleware already verified a configured Private Cloud credential
      (HTTP Basic Auth, OFINANCE_ACCESS_TOKEN, or OFINANCE_API_TOKEN), honors that identity
      so Private Cloud deployments do not suffer a 401 split-brain.
    - Otherwise in non-test environments (development, production, desktop): ALWAYS enforces a valid token.
      If OFINANCE_API_TOKEN / OFINANCE_ACCESS_TOKEN is not explicitly configured,
      settings.get_effective_api_token() generates a cryptographically random runtime token
      written only to a 0600 local file.
    - In test environment: enforces token whenever OFINANCE_API_TOKEN is configured;
      allows unauthenticated test fixtures only when no token is configured in test mode.
    """
    if getattr(request.state, "private_cloud_authenticated", False):
        auth_via = getattr(request.state, "authenticated_via", "private-cloud")
        return f"authenticated-{auth_via}"

    if not settings.require_api_auth and settings.app_env == "test":
        return "test-auth-disabled"

    expected_token = settings.get_effective_api_token()
    if expected_token is None:
        if settings.app_env == "test":
            return "test-anonymous"
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="API authentication token not initialized.",
            headers={"WWW-Authenticate": "Bearer"},
        )

    provided_token = extract_api_token(request)
    if not provided_token or not hmac.compare_digest(
        provided_token.encode("utf-8"), expected_token.encode("utf-8")
    ):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Authentication required: missing or invalid API token.",
            headers={"WWW-Authenticate": "Bearer"},
        )

    return "authenticated-operator"
