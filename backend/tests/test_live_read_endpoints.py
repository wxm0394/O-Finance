from __future__ import annotations
"""
Test Live Read-Only Subsystem Endpoints (/api/v1/*) & Beancount SSOT Projection (Phase 1)
Verifies that core read endpoints project real Beancount ledger data (accounts, transactions,
holdings with multi-letter tickers / {cost} / price directives, history, cashflow, journal entries).
"""

from pathlib import Path
import pytest
from httpx import AsyncClient

from app.core.config import settings
from app.ledger.beancount_bridge import BeancountBridge


RICH_SAMPLE_LEDGER = """\
option "title" "O-Finance Phase 1 SSOT Test Ledger"
option "operating_currency" "USD"
option "operating_currency" "CNY"

2026-01-01 open Assets:Banks:Checking:USBank USD
2026-01-01 open Assets:Brokerage:IBKR USD, NVDA, AAPL, O, 600036.SH
2026-01-01 open Liabilities:CreditCard USD
2026-01-01 open Equity:Opening-Balances USD, CNY
2026-01-01 open Income:Salary USD
2026-01-01 open Income:Dividends USD
2026-01-01 open Expenses:CloudInfrastructure USD

2026-01-01 * "Opening Balance" "Initial funding"
  Assets:Banks:Checking:USBank          10000.00 USD
  Assets:Brokerage:IBKR                 30000.00 USD
  Equity:Opening-Balances              -40000.00 USD

2026-01-15 * "Acme Corp" "January Payroll"
  Assets:Banks:Checking:USBank           8000.00 USD
  Income:Salary                         -8000.00 USD

2026-01-20 * "AWS" "Monthly Cloud Hosting"
  Expenses:CloudInfrastructure            500.00 USD
  Liabilities:CreditCard                 -500.00 USD

2026-02-05 * "IBKR" "Buy NVIDIA and Realty Income"
  Assets:Brokerage:IBKR                    100 NVDA {120.00 USD}
  Assets:Brokerage:IBKR                     50 O {55.00 USD}
  Assets:Brokerage:IBKR                -14750.00 USD

2026-02-10 * "IBKR" "Buy Apple and CMB via @ price"
  Assets:Brokerage:IBKR                     20 AAPL @ 200.00 USD
  Assets:Brokerage:IBKR                   1000 600036.SH @@ 5000.00 USD
  Assets:Brokerage:IBKR                 -9000.00 USD

2026-02-28 price NVDA 145.00 USD
2026-02-28 price AAPL 225.00 USD
2026-02-28 price O 60.00 USD
2026-02-28 price 600036.SH 5.50 USD
"""


@pytest.mark.asyncio
async def test_get_accounts_endpoint_reads_canonical_beancount(async_client: AsyncClient):
    res = await async_client.get("/api/v1/accounts")
    assert res.status_code == 200
    data = res.json()
    assert isinstance(data, list)
    assert len(data) >= 3
    ledger_accounts = {a["ledgerAccount"] for a in data}
    assert "Assets:Banks:Checking:USBank" in ledger_accounts
    assert "Assets:Brokerage:IBKR" in ledger_accounts
    assert "Assets:Banks:Checking:BOC" in ledger_accounts
    usbank = next(a for a in data if a["ledgerAccount"] == "Assets:Banks:Checking:USBank")
    assert usbank["currentBalance"] == 10000.0
    assert usbank["currency"] == "USD"
    assert usbank["dataFreshness"] == "Beancount Live"


@pytest.mark.asyncio
async def test_get_connectors_endpoint(async_client: AsyncClient):
    res = await async_client.get("/api/v1/connectors")
    assert res.status_code == 200
    data = res.json()
    assert isinstance(data, list)


@pytest.mark.asyncio
async def test_get_transactions_endpoint_reads_beancount(async_client: AsyncClient):
    res = await async_client.get("/api/v1/transactions")
    assert res.status_code == 200
    data = res.json()
    assert isinstance(data, list)
    assert len(data) >= 1
    assert data[0]["ledgerStatus"] == "Posted"


@pytest.mark.asyncio
async def test_get_portfolio_endpoints(async_client: AsyncClient):
    res_holdings = await async_client.get("/api/v1/portfolio/holdings")
    assert res_holdings.status_code == 200
    assert isinstance(res_holdings.json(), list)

    res_history = await async_client.get("/api/v1/portfolio/history")
    assert res_history.status_code == 200
    assert isinstance(res_history.json(), list)
    assert len(res_history.json()) >= 1

    res_cashflow = await async_client.get("/api/v1/portfolio/cashflow")
    assert res_cashflow.status_code == 200
    assert isinstance(res_cashflow.json(), list)


@pytest.mark.asyncio
async def test_get_market_endpoints(async_client: AsyncClient):
    res_watchlist = await async_client.get("/api/v1/market/watchlist")
    assert res_watchlist.status_code == 200
    assert isinstance(res_watchlist.json(), list)

    res_calendar = await async_client.get("/api/v1/market/calendar")
    assert res_calendar.status_code == 200
    assert isinstance(res_calendar.json(), list)


@pytest.mark.asyncio
async def test_get_ledger_entries_and_quant_backtests(async_client: AsyncClient):
    res_entries = await async_client.get("/api/v1/ledger/entries")
    assert res_entries.status_code == 200
    entries = res_entries.json()
    assert isinstance(entries, list)
    assert len(entries) >= 1
    # Must NOT inject mock INITIAL_JOURNAL_ENTRIES (JE-2026-001) when reading real ledger
    assert all(e.get("id") != "JE-2026-001" for e in entries)

    res_backtests = await async_client.get("/api/v1/quant/backtests")
    assert res_backtests.status_code == 200
    assert isinstance(res_backtests.json(), list)


@pytest.mark.asyncio
async def test_post_sync_trigger(async_client: AsyncClient):
    res = await async_client.post("/api/v1/sync/trigger", json={"targetInstitution": "Chase"})
    assert res.status_code == 200
    data = res.json()
    assert data["target"] == "Chase"
    assert "Simulated Sync Completed" in data["status"]


@pytest.mark.asyncio
async def test_get_assistant_usage_and_tools_endpoints(async_client: AsyncClient):
    res_usage = await async_client.get("/api/v1/assistant/usage")
    assert res_usage.status_code == 200
    data_usage = res_usage.json()
    assert "daily_budget_usd" in data_usage
    assert "spend_usd_today" in data_usage
    assert data_usage["daily_budget_usd"] == 25.0

    res_tools = await async_client.get("/api/v1/assistant/tools")
    assert res_tools.status_code == 200
    data_tools = res_tools.json()
    assert "available_tools" in data_tools
    assert data_tools["total_tools"] == len(data_tools["available_tools"])
    assert data_tools["total_tools"] >= 4


def test_beancount_bridge_parses_tickers_costs_and_price_directives(tmp_path: Path):
    ledger_file = tmp_path / "rich.beancount"
    ledger_file.write_text(RICH_SAMPLE_LEDGER, encoding="utf-8")

    parsed = BeancountBridge.parse_ledger_entries_and_balances(ledger_file)

    # 1. Open accounts & price directives parsed
    assert "Assets:Brokerage:IBKR" in parsed["open_accounts"]
    assert "NVDA" in parsed["open_accounts"]["Assets:Brokerage:IBKR"]["currencies"]
    assert parsed["prices"]["NVDA"]["price"] == 145.0
    assert parsed["prices"]["600036.SH"]["price"] == 5.5
    assert parsed["prices"]["O"]["price"] == 60.0

    # 2. Multi-letter, 1-char, and dotted numeric-prefix tickers tracked in balances
    ibkr_bal = parsed["balances"]["Assets:Brokerage:IBKR"]
    assert ibkr_bal["NVDA"] == 100.0
    assert ibkr_bal["O"] == 50.0
    assert ibkr_bal["AAPL"] == 20.0
    assert ibkr_bal["600036.SH"] == 1000.0
    assert ibkr_bal["USD"] == 6250.0  # 30000 - 14750 - 9000

    # 3. Cost and @ / @@ price metadata extracted on postings
    buy_nvda = parsed["entries"][3]
    nvda_posting = next(p for p in buy_nvda["postings"] if p["currency"] == "NVDA")
    assert nvda_posting["cost"] == {"amount": 120.0, "currency": "USD"}

    buy_aapl = parsed["entries"][4]
    aapl_posting = next(p for p in buy_aapl["postings"] if p["currency"] == "AAPL")
    assert aapl_posting["price"] == {"amount": 200.0, "currency": "USD", "total": False}
    cmb_posting = next(p for p in buy_aapl["postings"] if p["currency"] == "600036.SH")
    assert cmb_posting["price"] == {"amount": 5000.0, "currency": "USD", "total": True}

    # 4. Fallback bean-check validates {cost} and @ / @@ double-entry weights cleanly
    check = BeancountBridge._fallback_bean_check(ledger_file)
    assert check["valid"] is True, check["errors"]


@pytest.mark.asyncio
async def test_read_services_end_to_end_with_rich_beancount_ledger(
    async_client: AsyncClient, tmp_path: Path, monkeypatch
):
    ledger_file = tmp_path / "e2e.beancount"
    ledger_file.write_text(RICH_SAMPLE_LEDGER, encoding="utf-8")
    monkeypatch.setattr(settings, "beancount_file_path", str(ledger_file))

    # 1. Portfolio Holdings: NVDA, AAPL, O, 600036.SH with cost basis, market value, and unrealized P&L
    holdings_res = await async_client.get("/api/v1/portfolio/holdings")
    assert holdings_res.status_code == 200
    holdings = {h["symbol"]: h for h in holdings_res.json()}
    assert set(holdings.keys()) == {"NVDA", "AAPL", "O", "600036.SH"}

    assert holdings["NVDA"]["quantity"] == 100.0
    assert holdings["NVDA"]["costBasis"] == 120.0
    assert holdings["NVDA"]["currentPrice"] == 145.0
    assert holdings["NVDA"]["marketValue"] == 14500.0
    assert holdings["NVDA"]["unrealizedGainLoss"] == 2500.0

    assert holdings["AAPL"]["marketValue"] == 4500.0
    assert holdings["AAPL"]["unrealizedGainLoss"] == 500.0
    assert holdings["O"]["marketValue"] == 3000.0
    assert holdings["600036.SH"]["costBasis"] == 5.0
    assert holdings["600036.SH"]["marketValue"] == 5500.0
    assert holdings["600036.SH"]["unrealizedGainLoss"] == 500.0

    # 2. Accounts: IBKR combines cash (6250) + investments (14500 + 4500 + 3000 + 5500 = 27500) = 33750
    accounts_res = await async_client.get("/api/v1/accounts")
    assert accounts_res.status_code == 200
    accounts = {a["ledgerAccount"]: a for a in accounts_res.json()}
    assert accounts["Assets:Brokerage:IBKR"]["availableCash"] == 6250.0
    assert accounts["Assets:Brokerage:IBKR"]["investmentValue"] == 27500.0
    assert accounts["Assets:Brokerage:IBKR"]["currentBalance"] == 33750.0
    assert accounts["Liabilities:CreditCard"]["liabilityAmount"] == 500.0

    # 3. Cashflow: Jan inflow 8000, outflow -500, net 7500
    cf_res = await async_client.get("/api/v1/portfolio/cashflow")
    assert cf_res.status_code == 200
    cf = cf_res.json()
    assert cf == [{"date": "2026-01", "inflow": 8000.0, "outflow": -500.0, "net": 7500.0}]

    # 4. History: Jan & Feb net worth progression
    hist_res = await async_client.get("/api/v1/portfolio/history")
    assert hist_res.status_code == 200
    hist = hist_res.json()
    assert len(hist) == 2
    assert hist[0]["date"] == "2026-01"
    assert hist[0]["netWorth"] == 47500.0  # 18000 + 30000 - 500
    assert hist[1]["date"] == "2026-02"
    assert hist[1]["investments"] == 27500.0
    assert hist[1]["cash"] == 24250.0  # 18000 + 6250
    assert hist[1]["netWorth"] == 51250.0  # 24250 + 27500 - 500

    # 5. Transactions: 5 real ledger entries
    tx_res = await async_client.get("/api/v1/transactions")
    assert tx_res.status_code == 200
    txs = tx_res.json()
    assert len(txs) == 5
    tx_types = [t["type"] for t in txs]
    assert "Deposit" in tx_types
    assert "Expense" in tx_types
    assert "Buy" in tx_types
