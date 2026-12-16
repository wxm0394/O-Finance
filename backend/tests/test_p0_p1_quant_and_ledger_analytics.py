from __future__ import annotations
"""
Tests for P0 (Quant Engine Fidelity + Monte Carlo + Walk-Forward + Tail Risk)
and P1 (Beancount TWR/XIRR, Cash Drag, Lot-Level Tax-Loss Harvesting & /api/v1/ledger/analytics).
"""

from datetime import date, timedelta
import pytest
from httpx import AsyncClient

from app.core.config import settings
from app.ledger.beancount_bridge import BeancountBridge
from app.quant.backtest_engine import (
    run_monte_carlo_stress_test,
    run_parameterized_backtest,
)


@pytest.mark.parametrize(
    "strategy_id",
    [
        "ma_crossover",
        "cross_sectional_momentum",
        "bollinger_rsi_mean_reversion",
        "multi_asset_donchian",
        "quality_low_vol_fcf",
    ],
)
def test_p0_backtest_real_signals_and_validation_payload(strategy_id: str):
    res = run_parameterized_backtest(
        strategy_id=strategy_id,
        symbols=["AAPL", "MSFT", "NVDA"],
        start_date="2025-01-01",
        end_date="2025-12-31",
        initial_capital=100000.0,
        commission_bps=5.0,
        slippage_bps=2.0,
    )
    assert "calmar_ratio" in res
    assert "cvar_95_pct" in res
    assert "max_drawdown_duration_days" in res
    assert res["max_drawdown_duration_days"] >= 0

    mc = res["monte_carlo"]
    assert mc["iterations"] == 300
    assert mc["p5_final_capital"] <= mc["median_final_capital"] <= mc["p95_final_capital"]
    assert 0.0 <= mc["prob_profit_pct"] <= 100.0

    wf = res["walk_forward"]
    assert wf["folds"] >= 1
    assert "walk_forward_efficiency" in wf
    assert len(wf["fold_details"]) == wf["folds"]


def test_p0_monte_carlo_is_deterministic_with_seed():
    rets = [0.01, -0.005, 0.008, -0.012, 0.015, 0.004, -0.003] * 10
    mc1 = run_monte_carlo_stress_test(rets, initial_capital=50000.0, iterations=200, seed=99)
    mc2 = run_monte_carlo_stress_test(rets, initial_capital=50000.0, iterations=200, seed=99)
    assert mc1 == mc2
    assert mc1["p95_max_drawdown_pct"] >= 0.0


def test_p1_beancount_twr_xirr_and_cash_drag(tmp_path):
    ledger = tmp_path / "perf.beancount"
    ledger.write_text(
        '2025-01-01 * "Opening" "Seed capital"\n'
        '  Assets:Banks:Checking:USBank      20000.00 USD\n'
        '  Assets:Brokerage:IBKR             80000.00 USD\n'
        '  Equity:Opening-Balances         -100000.00 USD\n\n'
        '2025-06-01 * "Internal Transfer" "Move cash to IBKR"\n'
        '  Assets:Brokerage:IBKR             10000.00 USD\n'
        '  Assets:Banks:Checking:USBank     -10000.00 USD\n\n'
        '2025-12-01 * "Dividend" "Portfolio income"\n'
        '  Assets:Brokerage:IBKR             12000.00 USD\n'
        '  Income:Dividends                 -12000.00 USD\n',
        encoding="utf-8",
    )
    perf = BeancountBridge.compute_twr_xirr_and_cash_drag(ledger, base_currency="USD")
    assert perf["ending_nav"] == 112000.0
    assert perf["total_cash"] == 10000.0
    assert perf["total_invested"] == 102000.0
    assert perf["twr_pct"] == 12.0
    assert perf["xirr_pct"] > 0.0
    assert perf["cash_drag_pct"] > 0.0
    assert perf["estimated_annual_cash_drag_cost"] == 450.0


def test_p1_beancount_lot_tax_loss_harvesting_and_wash_sale(tmp_path):
    today = date.today()
    recent_date = (today - timedelta(days=10)).isoformat()
    old_date = (today - timedelta(days=400)).isoformat()
    ledger = tmp_path / "lots.beancount"
    ledger.write_text(
        f'{old_date} * "Schwab" "Buy TLT long-term lot"\n'
        '  Assets:Brokerage:Schwab    100 TLT {105.00 USD}\n'
        '  Assets:Banks:Checking   -10500.00 USD\n\n'
        f'{recent_date} * "IBKR" "Recent buy triggering wash sale"\n'
        '  Assets:Brokerage:IBKR       50 TLT {98.00 USD}\n'
        '  Assets:Banks:Checking    -4900.00 USD\n',
        encoding="utf-8",
    )
    res = BeancountBridge.analyze_lots_and_tax_loss_harvesting(
        ledger,
        market_prices={"TLT": 95.0},
        wash_sale_window_days=30,
        marginal_tax_rate=0.25,
    )
    assert len(res["open_lots"]) == 2
    assert len(res["tlh_candidates"]) == 2
    assert res["total_estimated_tax_shield"] == round((1000.0 + 150.0) * 0.25, 2)
    assert len(res["wash_sale_warnings"]) == 2
    assert any(lot["term"] == "Long-Term" for lot in res["open_lots"])
    assert any(lot["term"] == "Short-Term" for lot in res["open_lots"])


@pytest.mark.asyncio
async def test_p1_ledger_analytics_endpoint(async_client: AsyncClient, tmp_path, monkeypatch):
    ledger = tmp_path / "api_analytics.beancount"
    ledger.write_text(
        '2026-01-01 * "Opening"\n'
        '  Assets:Banks:Checking   10000.00 USD\n'
        '  Assets:Brokerage:IBKR   40000.00 USD\n'
        '  Equity:Opening         -50000.00 USD\n',
        encoding="utf-8",
    )
    monkeypatch.setattr(settings, "beancount_file_path", str(ledger))
    res = await async_client.get("/api/v1/ledger/analytics?base_currency=USD")
    assert res.status_code == 200
    data = res.json()
    assert data["base_currency"] == "USD"
    assert data["ending_nav"] == 50000.0
    assert data["cash_drag_pct"] == 20.0
    assert "tlh_candidates" in data
