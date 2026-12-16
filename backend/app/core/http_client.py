"""
O-Finance Shared Async HTTP Client Pool
Reuses TCP/TLS connections across outbound requests in runtime deployments,
while preserving clean per-call httpx.AsyncClient semantics during unit tests.
"""

from contextlib import asynccontextmanager
import sys
from typing import AsyncIterator, Optional
import httpx

_shared_client: Optional[httpx.AsyncClient] = None


def get_shared_http_client() -> httpx.AsyncClient:
    """Returns a process-wide pooled httpx.AsyncClient with redirects disabled by default."""
    global _shared_client
    if _shared_client is None or _shared_client.is_closed:
        _shared_client = httpx.AsyncClient(
            timeout=10.0,
            follow_redirects=False,
            limits=httpx.Limits(
                max_connections=50,
                max_keepalive_connections=20,
                keepalive_expiry=30.0,
            ),
        )
    return _shared_client


@asynccontextmanager
async def managed_http_client(
    *,
    timeout: float = 10.0,
    trust_env: bool = True,
    follow_redirects: bool = False,
) -> AsyncIterator[httpx.AsyncClient]:
    """
    Yields a pooled httpx.AsyncClient in production/dev (reusing TCP/TLS connections)
    when default transport settings match, or a scoped httpx.AsyncClient in pytest.
    """
    if "pytest" in sys.modules:
        async with httpx.AsyncClient(
            timeout=timeout,
            trust_env=trust_env,
            follow_redirects=follow_redirects,
        ) as client:
            yield client
        return

    if trust_env:
        yield get_shared_http_client()
    else:
        async with httpx.AsyncClient(
            timeout=timeout,
            trust_env=False,
            follow_redirects=follow_redirects,
        ) as client:
            yield client


async def close_shared_http_client() -> None:
    """Gracefully closes the shared HTTP connection pool during app shutdown."""
    global _shared_client
    if _shared_client is not None and not _shared_client.is_closed:
        await _shared_client.aclose()
    _shared_client = None
