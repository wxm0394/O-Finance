"""
Live PostgreSQL Integration Tests (CI & Local Postgres)

These tests explicitly exercise the live PostgreSQL database configured via
`OFINANCE_TEST_DATABASE_URL` (after `alembic upgrade head`), covering paths
that SQLite unit tests cannot verify:
- Alembic migration schema completeness on PostgreSQL
- Real PostgreSQL `pg_advisory_xact_lock` + `FOR UPDATE` audit hash chaining
- Cross-transaction persistence via `ReadStoreService`
- FastAPI read-service endpoints wired to the live PostgreSQL session factory
"""

import os
import uuid
import pytest
import pytest_asyncio
from sqlalchemy import text

from app.core.config import settings
import app.core.database as db_module
from app.core.database import check_database_connection, get_engine, get_session_factory
from app.services.audit_service import AuditService
from app.services.read_store_service import ReadStoreService

PG_TEST_URL = os.environ.get("OFINANCE_TEST_DATABASE_URL", "").strip()

pytestmark = [
    pytest.mark.postgres,
    pytest.mark.skipif(
        not PG_TEST_URL,
        reason="OFINANCE_TEST_DATABASE_URL is not set; skipping live PostgreSQL integration tests.",
    ),
]


@pytest_asyncio.fixture
async def postgres_db(monkeypatch):
    """
    Temporarily bind application settings to `OFINANCE_TEST_DATABASE_URL`,
    clearing and disposing the async engine cleanly before and after each test
    so unit tests remain completely isolated.
    """
    monkeypatch.setattr(settings, "database_url", PG_TEST_URL)
    monkeypatch.setattr(db_module, "_async_engine", None)
    monkeypatch.setattr(db_module, "_async_session_factory", None)
    monkeypatch.setattr(db_module, "_async_engine_url", None)

    engine = get_engine()
    session_factory = get_session_factory()
    assert engine is not None, "Expected PostgreSQL async engine to initialize"
    assert session_factory is not None, "Expected PostgreSQL async session factory to initialize"

    try:
        yield engine, session_factory
    finally:
        await engine.dispose()
        db_module._async_engine = None
        db_module._async_session_factory = None
        db_module._async_engine_url = None


async def test_postgres_connectivity_and_alembic_schema(postgres_db):
    """Verify PostgreSQL connectivity and that all Alembic-migrated tables exist."""
    _, session_factory = postgres_db

    connected, msg = await check_database_connection()
    assert connected is True, f"PostgreSQL connectivity check failed: {msg}"

    async with session_factory() as session:
        dialect_name = session.bind.dialect.name if session.bind else ""
        assert dialect_name == "postgresql"

        tables_res = await session.execute(
            text(
                "SELECT table_name FROM information_schema.tables "
                "WHERE table_schema = 'public'"
            )
        )
        tables = {row[0] for row in tables_res.fetchall()}

        expected_tables = {
            "alembic_version",
            "financial_accounts",
            "transaction_records",
            "approval_tasks",
            "audit_logs",
            "connectors",
            "market_watchlist",
            "backtest_experiments",
        }
        missing = expected_tables - tables
        assert not missing, f"Missing expected Alembic tables in PostgreSQL: {sorted(missing)}"

        rev_res = await session.execute(text("SELECT version_num FROM alembic_version"))
        revisions = [row[0] for row in rev_res.fetchall()]
        assert len(revisions) >= 1 and all(r.strip() for r in revisions)


async def test_postgres_read_store_cross_transaction_persistence(postgres_db):
    """Verify ReadStoreService persists and deletes records across PostgreSQL transactions."""
    _, session_factory = postgres_db
    suffix = uuid.uuid4().hex[:6].upper()
    conn_id = f"PG-CONN-{suffix}"
    symbol = f"PG{suffix}"
    exp_id = f"PG-EXP-{suffix}"

    try:
        async with session_factory() as session:
            await ReadStoreService.upsert_connector(
                session,
                {
                    "id": conn_id,
                    "name": "CI Postgres Connector",
                    "institution": "Postgres Test Bank",
                    "status": "Connected",
                    "type": "REST API",
                    "accountsLinked": 2,
                },
            )
            await ReadStoreService.upsert_watchlist_item(
                session,
                {
                    "symbol": symbol,
                    "name": "Postgres Integration Equity",
                    "price": 123.45,
                    "changePct": 1.25,
                    "currency": "USD",
                },
            )
            await ReadStoreService.save_backtest_experiment(
                session,
                {
                    "id": exp_id,
                    "strategyId": "pg_smoke",
                    "strategyName": "PG Smoke Momentum",
                    "symbol": symbol,
                    "startDate": "2026-01-01",
                    "endDate": "2026-10-31",
                    "initialCapital": 50000.0,
                    "metrics": {"sharpe": 1.42},
                },
            )
            await session.commit()

        # Verify persistence in a brand-new PostgreSQL session
        async with session_factory() as verify_session:
            connectors = await ReadStoreService.list_connectors(verify_session)
            assert any(c["id"] == conn_id for c in connectors)

            watchlist = await ReadStoreService.list_watchlist(verify_session)
            assert any(w["symbol"] == symbol and w["price"] == 123.45 for w in watchlist)

            backtests = await ReadStoreService.list_backtests(verify_session, limit=20)
            assert any(b["id"] == exp_id for b in backtests)

            deleted = await ReadStoreService.delete_watchlist_item(verify_session, symbol)
            assert deleted is True
            await verify_session.commit()
    finally:
        # Clean up synthetic test records so the CI database remains tidy
        async with session_factory() as cleanup_session:
            await cleanup_session.execute(
                text("DELETE FROM connectors WHERE id = :id"), {"id": conn_id}
            )
            await cleanup_session.execute(
                text("DELETE FROM market_watchlist WHERE symbol = :sym"), {"sym": symbol}
            )
            await cleanup_session.execute(
                text("DELETE FROM backtest_experiments WHERE id = :id"), {"id": exp_id}
            )
            await cleanup_session.commit()


async def test_postgres_audit_advisory_lock_and_hash_chain(postgres_db):
    """
    Exercise PostgreSQL's `pg_advisory_xact_lock` + `FOR UPDATE` audit chaining path
    and verify hash chain integrity within a rolled-back transaction.
    """
    _, session_factory = postgres_db

    async with session_factory() as session:
        first = await AuditService.append_entry(
            session=session,
            category="SECURITY",
            actor="ci-postgres-test",
            action="POSTGRES_CHAIN_CHECK_1",
            target="audit_logs",
            severity="INFO",
            details={"step": 1},
        )
        second = await AuditService.append_entry(
            session=session,
            category="SECURITY",
            actor="ci-postgres-test",
            action="POSTGRES_CHAIN_CHECK_2",
            target="audit_logs",
            severity="INFO",
            details={"step": 2},
        )

        assert second.prev_hash == first.verification_hash

        chain_ok, total_records, err = await AuditService.verify_database_chain_with_count(session)
        assert chain_ok is True, f"Audit chain verification failed on PostgreSQL: {err}"
        assert total_records >= 2
        assert err is None

        # Roll back uncommitted test rows so append-only audit_logs stays clean
        await session.rollback()


async def test_postgres_read_services_http_endpoints(postgres_db, async_client):
    """Smoke-test FastAPI PostgreSQL-backed read endpoints end-to-end against live Postgres."""
    resp_conn = await async_client.get("/api/v1/connectors")
    assert resp_conn.status_code == 200, resp_conn.text
    assert isinstance(resp_conn.json(), list)

    resp_watch = await async_client.get("/api/v1/market/watchlist")
    assert resp_watch.status_code == 200, resp_watch.text
    assert isinstance(resp_watch.json(), list)

    resp_bt = await async_client.get("/api/v1/quant/backtests")
    assert resp_bt.status_code == 200, resp_bt.text
    assert isinstance(resp_bt.json(), list)
