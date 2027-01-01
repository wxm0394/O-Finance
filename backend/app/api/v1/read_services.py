"""
O-Finance Read-Only Domain Services Endpoints (/api/v1/*)
Provides read-only endpoints for accounts, connectors, transactions, portfolio, market data, ledger entries, and sync triggers.
Ensures zero 404 errors when running frontend with VITE_DEMO_MODE=false.
"""

import asyncio
from typing import List, Dict, Any, Optional
from fastapi import APIRouter, HTTPException, status
from pydantic import BaseModel, Field

from app.core.config import settings
from app.core.database import get_session_factory
from app.ledger.beancount_bridge import BeancountBridge
from app.services.read_store_service import ReadStoreService

router = APIRouter(tags=["Read-Only Subsystem Feeds"])

# Mock / seed fallback datasets matching frontend types and mock structures
INITIAL_ACCOUNTS = [
    {
        "id": "ACC-001",
        "institution": "JPMorgan Chase",
        "accountName": "Primary Operating Checking",
        "accountNumberMasked": "•••• 4821",
        "accountType": "Checking",
        "currency": "USD",
        "currentBalance": 42150.80,
        "availableCash": 42150.80,
        "investmentValue": 0.0,
        "liabilityAmount": 0.0,
        "connectionStatus": "Connected",
        "dataFreshness": "Synced 10m ago",
        "region": "US",
        "connectorId": "CONN-JPMC",
    },
    {
        "id": "ACC-002",
        "institution": "Charles Schwab",
        "accountName": "Core Investment Brokerage",
        "accountNumberMasked": "•••• 9104",
        "accountType": "Brokerage",
        "currency": "USD",
        "currentBalance": 284910.45,
        "availableCash": 18450.00,
        "investmentValue": 266460.45,
        "liabilityAmount": 0.0,
        "connectionStatus": "Connected",
        "dataFreshness": "Synced 5m ago",
        "region": "US",
        "connectorId": "CONN-SCHW",
    },
    {
        "id": "ACC-003",
        "institution": "Interactive Brokers",
        "accountName": "Global Multi-Currency Trading",
        "accountNumberMasked": "•••• 3319",
        "accountType": "Brokerage",
        "currency": "USD",
        "currentBalance": 145200.00,
        "availableCash": 32100.00,
        "investmentValue": 113100.00,
        "liabilityAmount": 0.0,
        "connectionStatus": "Connected",
        "dataFreshness": "Synced 15m ago",
        "region": "US",
        "connectorId": "CONN-IBKR",
    },
    {
        "id": "ACC-004",
        "institution": "HSBC UK",
        "accountName": "Sterling Treasury Account",
        "accountNumberMasked": "•••• 7712",
        "accountType": "Savings",
        "currency": "GBP",
        "currentBalance": 35800.00,
        "availableCash": 35800.00,
        "investmentValue": 0.0,
        "liabilityAmount": 0.0,
        "connectionStatus": "Connected",
        "dataFreshness": "Synced 1h ago",
        "region": "UK",
        "connectorId": "CONN-HSBC",
    },
    {
        "id": "ACC-005",
        "institution": "Bank of China",
        "accountName": "RMB Settlement Savings",
        "accountNumberMasked": "•••• 6888",
        "accountType": "Savings",
        "currency": "CNY",
        "currentBalance": 185000.00,
        "availableCash": 185000.00,
        "investmentValue": 0.0,
        "liabilityAmount": 0.0,
        "connectionStatus": "Connected",
        "dataFreshness": "Synced 2h ago",
        "region": "CN",
        "connectorId": "CONN-BOC",
    },
]

INITIAL_TRANSACTIONS = [
    {
        "id": "TX-1001",
        "accountId": "ACC-001",
        "date": "2026-11-01",
        "type": "Deposit",
        "category": "Income: Salary",
        "description": "Monthly Payroll Direct Deposit",
        "payee": "Acme Corp Payroll",
        "amount": 12500.00,
        "currency": "USD",
        "ledgerStatus": "Posted",
    },
    {
        "id": "TX-1002",
        "accountId": "ACC-001",
        "date": "2026-11-01",
        "type": "Transfer",
        "category": "Transfer: Brokerage Funding",
        "description": "Outbound Transfer to Schwab Brokerage",
        "payee": "Charles Schwab",
        "amount": -5000.00,
        "currency": "USD",
        "ledgerStatus": "Posted",
        "transferPairId": "TX-1003",
    },
    {
        "id": "TX-1003",
        "accountId": "ACC-002",
        "date": "2026-11-01",
        "type": "Transfer",
        "category": "Transfer: Checking Deposit",
        "description": "Inbound Transfer from Chase Checking",
        "payee": "JPMorgan Chase",
        "amount": 5000.00,
        "currency": "USD",
        "ledgerStatus": "Posted",
        "transferPairId": "TX-1002",
    },
]

INITIAL_HOLDINGS = [
    {
        "id": "HOLD-001",
        "symbol": "AAPL",
        "name": "Apple Inc.",
        "assetClass": "Equities",
        "sector": "Information Technology",
        "quantity": 450,
        "costBasis": 165.20,
        "currentPrice": 232.50,
        "marketValue": 104625.00,
        "unrealizedGainLoss": 30285.00,
        "unrealizedGainLossPct": 40.71,
        "currency": "USD",
        "accountId": "ACC-002",
    },
    {
        "id": "HOLD-002",
        "symbol": "NVDA",
        "name": "NVIDIA Corporation",
        "assetClass": "Equities",
        "sector": "Semiconductors",
        "quantity": 600,
        "costBasis": 45.80,
        "currentPrice": 141.20,
        "marketValue": 84720.00,
        "unrealizedGainLoss": 57240.00,
        "unrealizedGainLossPct": 208.29,
        "currency": "USD",
        "accountId": "ACC-002",
    },
    {
        "id": "HOLD-003",
        "symbol": "MSFT",
        "name": "Microsoft Corporation",
        "assetClass": "Equities",
        "sector": "Information Technology",
        "quantity": 180,
        "costBasis": 320.00,
        "currentPrice": 428.10,
        "marketValue": 77058.00,
        "unrealizedGainLoss": 19458.00,
        "unrealizedGainLossPct": 33.78,
        "currency": "USD",
        "accountId": "ACC-002",
    },
]

NET_WORTH_HISTORY_12M = [
    {"date": "2025-12", "netWorth": 485000.00, "investments": 320000.00, "cash": 165000.00},
    {"date": "2026-01", "netWorth": 492000.00, "investments": 328000.00, "cash": 164000.00},
    {"date": "2026-02", "netWorth": 501000.00, "investments": 336000.00, "cash": 165000.00},
    {"date": "2026-03", "netWorth": 510000.00, "investments": 345000.00, "cash": 165000.00},
    {"date": "2026-04", "netWorth": 518000.00, "investments": 352000.00, "cash": 166000.00},
    {"date": "2026-05", "netWorth": 526000.00, "investments": 359000.00, "cash": 167000.00},
    {"date": "2026-06", "netWorth": 535000.00, "investments": 367000.00, "cash": 168000.00},
    {"date": "2026-07", "netWorth": 542000.00, "investments": 373000.00, "cash": 169000.00},
    {"date": "2026-08", "netWorth": 551000.00, "investments": 381000.00, "cash": 170000.00},
    {"date": "2026-09", "netWorth": 560000.00, "investments": 389000.00, "cash": 171000.00},
    {"date": "2026-10", "netWorth": 570000.00, "investments": 398000.00, "cash": 172000.00},
    {"date": "2026-11", "netWorth": 580000.00, "investments": 408000.00, "cash": 172000.00},
]

CASH_FLOW_12M = [
    {"date": "2025-12", "inflow": 12500.00, "outflow": -6200.00, "net": 6300.00},
    {"date": "2026-01", "inflow": 12500.00, "outflow": -5800.00, "net": 6700.00},
    {"date": "2026-02", "inflow": 13000.00, "outflow": -6100.00, "net": 6900.00},
    {"date": "2026-03", "inflow": 12500.00, "outflow": -5900.00, "net": 6600.00},
    {"date": "2026-04", "inflow": 12500.00, "outflow": -6300.00, "net": 6200.00},
    {"date": "2026-05", "inflow": 14000.00, "outflow": -6000.00, "net": 8000.00},
    {"date": "2026-06", "inflow": 12500.00, "outflow": -5700.00, "net": 6800.00},
    {"date": "2026-07", "inflow": 12500.00, "outflow": -6400.00, "net": 6100.00},
    {"date": "2026-08", "inflow": 13500.00, "outflow": -6100.00, "net": 7400.00},
    {"date": "2026-09", "inflow": 12500.00, "outflow": -5900.00, "net": 6600.00},
    {"date": "2026-10", "inflow": 12500.00, "outflow": -6200.00, "net": 6300.00},
    {"date": "2026-11", "inflow": 12500.00, "outflow": -5500.00, "net": 7000.00},
]

ECONOMIC_CALENDAR_EVENTS = [
    {"date": "2026-11-06", "event": "US Non-Farm Payrolls & Unemployment Rate", "importance": "High", "actual": "182K", "forecast": "170K", "previous": "154K"},
    {"date": "2026-11-12", "event": "US Consumer Price Index (CPI YoY)", "importance": "High", "actual": "--", "forecast": "2.4%", "previous": "2.5%"},
]

INITIAL_JOURNAL_ENTRIES = [
    {
        "id": "JE-2026-001",
        "date": "2026-11-01",
        "flag": "*",
        "payee": "Acme Corp Payroll",
        "narration": "Monthly Payroll Direct Deposit",
        "postings": [
            {"account": "Assets:USD:Chase:Checking", "amount": 12500.00, "currency": "USD"},
            {"account": "Income:Salary", "amount": -12500.00, "currency": "USD"},
        ],
        "status": "Posted",
        "sourceTransactionId": "TX-1001",
    }
]



class ConnectorUpsertRequest(BaseModel):
    id: Optional[str] = None
    name: str = Field(..., min_length=1, max_length=256)
    institution: str = Field(..., min_length=1, max_length=128)
    status: str = Field(default="Connected", max_length=64)
    type: str = Field(default="REST API", max_length=64)
    lastSynced: str = Field(default="Never", max_length=64)
    accountsLinked: int = Field(default=0, ge=0)
    hasAnomaly: bool = False


class WatchlistUpsertRequest(BaseModel):
    symbol: str = Field(..., min_length=1, max_length=32)
    name: str = Field(default="", max_length=256)
    price: float = Field(default=0.0, ge=0.0)
    changePct: float = 0.0
    currency: str = Field(default="USD", max_length=16)


class BacktestSaveRequest(BaseModel):
    id: Optional[str] = None
    strategyId: str = Field(..., min_length=1, max_length=64)
    strategyName: str = Field(..., min_length=1, max_length=256)
    symbol: str = Field(..., min_length=1, max_length=32)
    benchmark: str = Field(default="S&P 500 (SPX)", max_length=128)
    startDate: str = Field(..., min_length=4, max_length=16)
    endDate: str = Field(..., min_length=4, max_length=16)
    initialCapital: float = Field(default=100000.0, gt=0.0)
    commissionBps: float = Field(default=5.0, ge=0.0)
    slippageBps: float = Field(default=2.0, ge=0.0)
    metrics: Dict[str, Any] = Field(default_factory=dict)


@router.get("/accounts", summary="Get Accounts List")
async def get_accounts() -> List[Dict[str, Any]]:
    return INITIAL_ACCOUNTS


@router.get("/connectors", summary="Get Connectors List (PostgreSQL)")
async def get_connectors() -> List[Dict[str, Any]]:
    factory = get_session_factory()
    if factory is None:
        return []
    async with factory() as session:
        return await ReadStoreService.list_connectors(session)


@router.post("/connectors", summary="Create or Update Connector (PostgreSQL)")
async def upsert_connector(payload: ConnectorUpsertRequest) -> Dict[str, Any]:
    factory = get_session_factory()
    if factory is None:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Database is not configured for connector persistence.",
        )
    async with factory() as session:
        record = await ReadStoreService.upsert_connector(session, payload.model_dump())
        await session.commit()
        return record


@router.get("/transactions", summary="Get Transactions List")
async def get_transactions() -> List[Dict[str, Any]]:
    return INITIAL_TRANSACTIONS


@router.get("/portfolio/holdings", summary="Get Portfolio Holdings")
async def get_portfolio_holdings() -> List[Dict[str, Any]]:
    return INITIAL_HOLDINGS


@router.get("/portfolio/history", summary="Get Portfolio Net Worth History")
async def get_portfolio_history() -> List[Dict[str, Any]]:
    return NET_WORTH_HISTORY_12M


@router.get("/portfolio/cashflow", summary="Get Portfolio Cash Flow History")
async def get_portfolio_cashflow() -> List[Dict[str, Any]]:
    return CASH_FLOW_12M


@router.get("/market/watchlist", summary="Get Market Watchlist (PostgreSQL)")
async def get_market_watchlist() -> List[Dict[str, Any]]:
    factory = get_session_factory()
    if factory is None:
        return []
    async with factory() as session:
        return await ReadStoreService.list_watchlist(session)


@router.post("/market/watchlist", summary="Add or Update Watchlist Symbol (PostgreSQL)")
async def upsert_market_watchlist(payload: WatchlistUpsertRequest) -> Dict[str, Any]:
    factory = get_session_factory()
    if factory is None:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Database is not configured for watchlist persistence.",
        )
    async with factory() as session:
        record = await ReadStoreService.upsert_watchlist_item(session, payload.model_dump())
        await session.commit()
        return record


@router.delete("/market/watchlist/{symbol}", summary="Remove Watchlist Symbol (PostgreSQL)")
async def delete_market_watchlist(symbol: str) -> Dict[str, Any]:
    factory = get_session_factory()
    if factory is None:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Database is not configured for watchlist persistence.",
        )
    async with factory() as session:
        deleted = await ReadStoreService.delete_watchlist_item(session, symbol)
        await session.commit()
        if not deleted:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=f"Symbol '{symbol}' not found.")
        return {"deleted": True, "symbol": symbol.strip().upper()}


@router.get("/market/calendar", summary="Get Economic Calendar Events")
async def get_market_calendar() -> List[Dict[str, Any]]:
    return ECONOMIC_CALENDAR_EVENTS


@router.get("/ledger/entries", summary="Get Journal Entries List")
async def get_ledger_entries() -> List[Dict[str, Any]]:
    parsed = await asyncio.to_thread(BeancountBridge.parse_ledger_entries_and_balances, settings.beancount_file_path)
    file_entries = parsed.get("entries", [])
    existing_ids = {e["id"] for e in file_entries if "id" in e}
    result = list(file_entries)
    for initial in INITIAL_JOURNAL_ENTRIES:
        if initial["id"] not in existing_ids:
            result.append(initial)
    return result


@router.get("/quant/backtests", summary="Get Backtest Registry List (PostgreSQL)")
async def get_quant_backtests() -> List[Dict[str, Any]]:
    factory = get_session_factory()
    if factory is None:
        return []
    async with factory() as session:
        return await ReadStoreService.list_backtests(session)


@router.post("/quant/backtests", summary="Persist Backtest Experiment (PostgreSQL)")
async def save_quant_backtest(payload: BacktestSaveRequest) -> Dict[str, Any]:
    factory = get_session_factory()
    if factory is None:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Database is not configured for backtest persistence.",
        )
    async with factory() as session:
        record = await ReadStoreService.save_backtest_experiment(session, payload.model_dump())
        await session.commit()
        return record


@router.post("/sync/trigger", summary="Trigger Simulated Connector Sync")
async def trigger_simulated_sync(payload: Optional[Dict[str, Any]] = None) -> Dict[str, Any]:
    target = (payload or {}).get("targetInstitution", "All Demo Accounts")
    return {
        "timestamp": "2026-11-06 03:24:00 UTC",
        "status": "Simulated Sync Completed — No Real Financial Institution Connected",
        "target": target,
    }
