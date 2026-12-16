from __future__ import annotations
"""
Tests for P2: Deterministic Portfolio Optimizer (HRP / Black-Litterman / Inverse-Volatility),
Discrete Share Rebalance Staging to Approval Inbox (HITL), and OFinanceAssistant Tool Bindings.
"""

import pytest
import pytest_asyncio
from httpx import AsyncClient
from sqlalchemy.ext.asyncio import create_async_engine, async_sessionmaker, AsyncSession
from sqlalchemy import select

from app.main import app
from app.assistant.runtime import OFinanceAssistantRuntime
from app.core.database import Base, get_db_session
from app.models.approval import ApprovalTaskModel
from app.quant.portfolio_optimizer import optimize_portfolio_allocation


@pytest_asyncio.fixture
async def p2_db():
    engine = create_async_engine("sqlite+aiosqlite:///:memory:", echo=False)
    async with engine.begin() as conn:
        await conn.run_sync(Base.metadata.create_all)
    factory = async_sessionmaker(bind=engine, expire_on_commit=False, class_=AsyncSession)

    async def override_db():
        async with factory() as s:
            try:
                yield s
            except Exception:
                await s.rollback()
                raise

    app.dependency_overrides[get_db_session] = override_db
    yield factory
    app.dependency_overrides.clear()
    await engine.dispose()


@pytest.mark.parametrize("method", ["hrp", "black_litterman", "inverse_volatility"])
def test_p2_optimizer_weights_sum_to_100_and_respect_cap(method: str):
    res = optimize_portfolio_allocation(
        symbols=["AAPL", "MSFT", "NVDA", "VOO", "TLT"],
        method=method,
        max_weight=0.30,
        views={"NVDA": 0.22, "TLT": 0.05},
        current_holdings={
            "NVDA": {"quantity": 400, "price": 140.0},
            "VOO": {"quantity": 50, "price": 500.0},
            "TLT": {"quantity": 100, "price": 95.0},
        },
        available_cash=15000.0,
    )
    weights = res["target_weights"]
    assert abs(sum(weights.values()) - 100.0) < 0.2
    for w in weights.values():
        assert 0.0 <= w <= 30.05
    assert res["expected_annual_volatility_pct"] > 0
    assert res["diversification_ratio"] >= 1.0
    plan = res["rebalance_plan"]
    assert plan["residual_cash"] >= 0.0
    assert len(plan["trades"]) >= 1


@pytest.mark.asyncio
async def test_p2_optimize_and_stage_rebalance_endpoints(async_client: AsyncClient, p2_db):
    opt_res = await async_client.post(
        "/api/v1/quant/optimize-portfolio",
        json={
            "method": "black_litterman",
            "symbols": ["NVDA", "VOO", "MSFT", "TLT"],
            "max_weight": 0.35,
            "views": {"NVDA": 0.20, "TLT": 0.05},
            "current_holdings": {
                "NVDA": {"quantity": 300, "price": 140.0},
                "VOO": {"quantity": 20, "price": 510.0},
                "MSFT": {"quantity": 10, "price": 420.0},
                "TLT": {"quantity": 50, "price": 95.0},
            },
            "available_cash": 10000.0,
        },
    )
    assert opt_res.status_code == 200
    opt_data = opt_res.json()
    assert opt_data["method"] == "black_litterman"
    trades = opt_data["rebalance_plan"]["trades"]
    assert len(trades) >= 1

    stage_res = await async_client.post(
        "/api/v1/quant/stage-rebalance",
        json={
            "method": "black_litterman",
            "trades": [
                {
                    "symbol": trades[0]["symbol"],
                    "side": trades[0]["side"],
                    "shares": trades[0]["shares"],
                    "estimated_price": trades[0]["estimated_price"],
                    "broker": "ibkr",
                    "account_id": "U12345678",
                }
            ],
        },
    )
    assert stage_res.status_code == 200
    stage_data = stage_res.json()
    assert stage_data["status"] == "PENDING_APPROVAL"
    assert stage_data["staged_count"] == 1

    async with p2_db() as session:
        q = await session.execute(select(ApprovalTaskModel).where(ApprovalTaskModel.id == stage_data["approval_ids"][0]))
        task = q.scalar_one_or_none()
        assert task is not None
        assert task.status == "Pending"
        assert task.action == "execute_brokerage_order"


def test_p2_assistant_runtime_deterministic_tools_bound():
    runtime = OFinanceAssistantRuntime()
    res_opt = runtime.invoke_tool(
        "portfolio_analysis",
        "optimize_portfolio_allocation",
        payload={"symbols": ["AAPL", "MSFT", "TLT"], "method": "hrp", "max_weight": 0.5},
    )
    assert res_opt.success is True
    assert res_opt.output["source"] == "deterministic_portfolio_optimizer"
    assert "target_weights" in res_opt.output

    res_bc = runtime.invoke_tool(
        "risk_analysis",
        "compute_beancount_analytics",
        payload={"base_currency": "USD"},
    )
    assert res_bc.success is True
    assert res_bc.output["source"] == "beancount_analytics_engine"
    assert "twr_pct" in res_bc.output

    # Mode isolation preserved: research mode must NOT access optimizer
    res_denied = runtime.invoke_tool("research", "optimize_portfolio_allocation")
    assert res_denied.success is False
    assert "PERMISSION_DENIED" in res_denied.message
