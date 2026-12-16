from __future__ import annotations
"""
Regression Tests for Performance & Framework Optimizations:
1. Beancount parse cache hit & automatic invalidation on atomic append
2. Backtest O(D * S) cursor consistency across multi-month range
3. Single-pass AuditService.verify_database_chain_with_count + pagination
4. GZipMiddleware registration on FastAPI app
"""

import pytest
import pytest_asyncio
from fastapi.middleware.gzip import GZipMiddleware
from sqlalchemy.ext.asyncio import create_async_engine, async_sessionmaker, AsyncSession

from app.main import app
from app.core.database import Base, get_db_session
from app.ledger.beancount_bridge import BeancountBridge
from app.quant.backtest_engine import run_parameterized_backtest
from app.services.approval_service import ApprovalService
from app.services.audit_service import AuditService


def test_gzip_middleware_registered():
    assert any(m.cls is GZipMiddleware for m in app.user_middleware)


def test_beancount_parse_cache_and_invalidation(tmp_path):
    ledger = tmp_path / "cached.beancount"
    entry1 = (
        '2026-01-01 * "Payee A" "Init"\n'
        '  Assets:Bank:Checking  -100.00 USD\n'
        '  Expenses:Food          100.00 USD'
    )
    BeancountBridge.append_entry_atomic(ledger, entry1)
    res1 = BeancountBridge.parse_ledger_entries_and_balances(ledger)
    assert len(res1["entries"]) == 1
    assert res1["balances"]["Assets:Bank:Checking"]["USD"] == -100.0

    # Mutating returned dict must not corrupt internal cache
    res1["entries"].clear()
    res1_cached = BeancountBridge.parse_ledger_entries_and_balances(ledger)
    assert len(res1_cached["entries"]) == 1

    # Appending new entry invalidates cache automatically
    entry2 = (
        '2026-01-02 * "Payee B" "Coffee"\n'
        '  Assets:Bank:Checking   -25.00 USD\n'
        '  Expenses:Food           25.00 USD'
    )
    BeancountBridge.append_entry_atomic(ledger, entry2)
    res2 = BeancountBridge.parse_ledger_entries_and_balances(ledger)
    assert len(res2["entries"]) == 2
    assert res2["balances"]["Assets:Bank:Checking"]["USD"] == -125.0


def test_backtest_cursor_determinism():
    r1 = run_parameterized_backtest(
        strategy_id="ma_crossover",
        symbols=["AAPL", "MSFT", "SPY"],
        start_date="2024-01-01",
        end_date="2025-12-31",
        initial_capital=100000.0,
    )
    r2 = run_parameterized_backtest(
        strategy_id="ma_crossover",
        symbols=["AAPL", "MSFT", "SPY"],
        start_date="2024-01-01",
        end_date="2025-12-31",
        initial_capital=100000.0,
    )
    assert r1["final_capital"] == r2["final_capital"]
    assert r1["sharpe_ratio"] == r2["sharpe_ratio"]
    assert len(r1["equity_curve"]) > 400


@pytest.mark.asyncio
async def test_audit_and_approvals_pagination_and_single_pass_verify(async_client):
    engine = create_async_engine("sqlite+aiosqlite:///:memory:", echo=False)
    async with engine.begin() as conn:
        await conn.run_sync(Base.metadata.create_all)
    session_factory = async_sessionmaker(bind=engine, expire_on_commit=False, class_=AsyncSession)

    async def override_db():
        async with session_factory() as s:
            yield s

    app.dependency_overrides[get_db_session] = override_db
    try:
        async with session_factory() as session:
            for i in range(4):
                await AuditService.append_entry(
                    session=session,
                    category="System",
                    actor="Tester",
                    action=f"act_{i}",
                    target=f"tgt_{i}",
                )
            await ApprovalService.create_approval_task(
                session=session,
                task_mode="accounting",
                action="post_journal",
                target="Assets:Bank",
                title="Task 1",
                proposed_action="Act 1",
                payload={"k": 1},
            )
            await session.commit()

        res_v = await async_client.get("/api/v1/audit/verify")
        assert res_v.status_code == 200
        assert res_v.json()["chain_verified"] is True
        assert res_v.json()["total_records"] == 4

        res_page = await async_client.get("/api/v1/audit/logs?limit=2&offset=1")
        assert res_page.status_code == 200
        assert len(res_page.json()) == 2
        assert res_page.json()[0]["action"] == "act_1"

        res_appr = await async_client.get("/api/v1/approvals?status=Pending&limit=1")
        assert res_appr.status_code == 200
        assert len(res_appr.json()) == 1
    finally:
        app.dependency_overrides.clear()
        await engine.dispose()
