"""
O-Finance Read-Only Domain Services Endpoints (/api/v1/*)
- Core ledger & portfolio endpoints (/accounts, /transactions, /portfolio/holdings,
  /portfolio/history, /portfolio/cashflow, /ledger/entries) read directly from the
  canonical Beancount ledger via BeancountBridge + LedgerReadService (Phase 1 SSOT).
- Connectors, market watchlist, and quant backtests persist in PostgreSQL via
  ReadStoreService (Phase 2).
"""

import asyncio
from typing import Any, Dict, List, Optional
from fastapi import APIRouter, HTTPException, status
from pydantic import BaseModel, Field

from app.core.config import settings
from app.core.database import get_session_factory
from app.ledger.beancount_bridge import BeancountBridge
from app.services.ledger_read_service import LedgerReadService
from app.services.read_store_service import ReadStoreService

router = APIRouter(tags=["Read-Only Subsystem Feeds"])

ECONOMIC_CALENDAR_EVENTS = [
    {"date": "2026-11-06", "event": "US Non-Farm Payrolls & Unemployment Rate", "importance": "High", "actual": "182K", "forecast": "170K", "previous": "154K"},
    {"date": "2026-11-12", "event": "US Consumer Price Index (CPI YoY)", "importance": "High", "actual": "--", "forecast": "2.4%", "previous": "2.5%"},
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


async def _load_parsed_ledger() -> Dict[str, Any]:
    return await asyncio.to_thread(
        BeancountBridge.parse_ledger_entries_and_balances,
        settings.beancount_file_path,
    )


@router.get("/accounts", summary="Get Accounts List (Beancount SSOT)")
async def get_accounts() -> List[Dict[str, Any]]:
    parsed = await _load_parsed_ledger()
    return LedgerReadService.project_accounts(parsed)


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


@router.get("/transactions", summary="Get Transactions List (Beancount SSOT)")
async def get_transactions() -> List[Dict[str, Any]]:
    parsed = await _load_parsed_ledger()
    return LedgerReadService.project_transactions(parsed)


@router.get("/portfolio/holdings", summary="Get Portfolio Holdings (Beancount SSOT)")
async def get_portfolio_holdings() -> List[Dict[str, Any]]:
    parsed = await _load_parsed_ledger()
    return LedgerReadService.project_portfolio_holdings(parsed)


@router.get("/portfolio/history", summary="Get Portfolio Net Worth History (Beancount SSOT)")
async def get_portfolio_history() -> List[Dict[str, Any]]:
    parsed = await _load_parsed_ledger()
    return LedgerReadService.project_portfolio_history(parsed)


@router.get("/portfolio/cashflow", summary="Get Portfolio Cash Flow History (Beancount SSOT)")
async def get_portfolio_cashflow() -> List[Dict[str, Any]]:
    parsed = await _load_parsed_ledger()
    return LedgerReadService.project_portfolio_cashflow(parsed)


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


@router.get("/ledger/entries", summary="Get Journal Entries List (Beancount SSOT)")
async def get_ledger_entries() -> List[Dict[str, Any]]:
    parsed = await _load_parsed_ledger()
    return LedgerReadService.project_ledger_entries(parsed)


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
