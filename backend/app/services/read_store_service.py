"""
O-Finance PostgreSQL Read/Write Store Service (Phase 2)
Provides async persistence for connectors, market watchlist items, and quant backtest
experiments backed by SQLAlchemy 2.x (PostgreSQL in production/CI, SQLite portable fallback).
"""

from __future__ import annotations

import json
import uuid
from typing import Any, Dict, List, Optional
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.connector import ConnectorModel
from app.models.watchlist import WatchlistItemModel
from app.models.backtest import BacktestExperimentModel


class ReadStoreService:
    """Async repository for connectors, market watchlist, and backtest experiments."""

    @classmethod
    async def list_connectors(cls, session: AsyncSession) -> List[Dict[str, Any]]:
        result = await session.execute(select(ConnectorModel).order_by(ConnectorModel.id.asc()))
        return [row.to_dict() for row in result.scalars().all()]

    @classmethod
    async def upsert_connector(cls, session: AsyncSession, payload: Dict[str, Any]) -> Dict[str, Any]:
        conn_id = str(payload.get("id") or f"CONN-{uuid.uuid4().hex[:8].upper()}").strip()
        existing = await session.get(ConnectorModel, conn_id)
        if existing is None:
            existing = ConnectorModel(
                id=conn_id,
                name=str(payload["name"]).strip(),
                institution=str(payload["institution"]).strip(),
                status=str(payload.get("status", "Connected")).strip(),
                connector_type=str(payload.get("type", payload.get("connector_type", "REST API"))).strip(),
                last_synced=str(payload.get("lastSynced", payload.get("last_synced", "Never"))).strip(),
                accounts_linked=int(payload.get("accountsLinked", payload.get("accounts_linked", 0))),
                has_anomaly=bool(payload.get("hasAnomaly", payload.get("has_anomaly", False))),
            )
            session.add(existing)
        else:
            existing.name = str(payload.get("name", existing.name)).strip()
            existing.institution = str(payload.get("institution", existing.institution)).strip()
            existing.status = str(payload.get("status", existing.status)).strip()
            existing.connector_type = str(
                payload.get("type", payload.get("connector_type", existing.connector_type))
            ).strip()
            existing.last_synced = str(
                payload.get("lastSynced", payload.get("last_synced", existing.last_synced))
            ).strip()
            existing.accounts_linked = int(
                payload.get("accountsLinked", payload.get("accounts_linked", existing.accounts_linked))
            )
            existing.has_anomaly = bool(
                payload.get("hasAnomaly", payload.get("has_anomaly", existing.has_anomaly))
            )
        await session.flush()
        return existing.to_dict()

    @classmethod
    async def list_watchlist(cls, session: AsyncSession) -> List[Dict[str, Any]]:
        result = await session.execute(select(WatchlistItemModel).order_by(WatchlistItemModel.symbol.asc()))
        return [row.to_dict() for row in result.scalars().all()]

    @classmethod
    async def upsert_watchlist_item(cls, session: AsyncSession, payload: Dict[str, Any]) -> Dict[str, Any]:
        symbol = str(payload["symbol"]).strip().upper()
        existing = await session.get(WatchlistItemModel, symbol)
        if existing is None:
            existing = WatchlistItemModel(
                symbol=symbol,
                name=str(payload.get("name", symbol)).strip(),
                price=float(payload.get("price", 0.0)),
                change_pct=float(payload.get("changePct", payload.get("change_pct", 0.0))),
                currency=str(payload.get("currency", "USD")).strip().upper(),
            )
            session.add(existing)
        else:
            existing.name = str(payload.get("name", existing.name)).strip()
            existing.price = float(payload.get("price", existing.price))
            existing.change_pct = float(payload.get("changePct", payload.get("change_pct", existing.change_pct)))
            existing.currency = str(payload.get("currency", existing.currency)).strip().upper()
        await session.flush()
        return existing.to_dict()

    @classmethod
    async def delete_watchlist_item(cls, session: AsyncSession, symbol: str) -> bool:
        existing = await session.get(WatchlistItemModel, symbol.strip().upper())
        if existing is None:
            return False
        await session.delete(existing)
        await session.flush()
        return True

    @classmethod
    async def list_backtests(cls, session: AsyncSession, limit: int = 100) -> List[Dict[str, Any]]:
        result = await session.execute(
            select(BacktestExperimentModel)
            .order_by(BacktestExperimentModel.created_at.desc(), BacktestExperimentModel.id.desc())
            .limit(max(1, min(limit, 500)))
        )
        return [row.to_dict() for row in result.scalars().all()]

    @classmethod
    async def save_backtest_experiment(cls, session: AsyncSession, payload: Dict[str, Any]) -> Dict[str, Any]:
        exp_id = str(payload.get("id") or f"EXP-{uuid.uuid4().hex[:8].upper()}").strip()
        metrics_obj = payload.get("metrics") or {}
        metrics_json = metrics_obj if isinstance(metrics_obj, str) else json.dumps(metrics_obj, sort_keys=True)

        existing = await session.get(BacktestExperimentModel, exp_id)
        if existing is None:
            existing = BacktestExperimentModel(
                id=exp_id,
                strategy_id=str(payload.get("strategyId", payload.get("strategy_id", "custom"))).strip(),
                strategy_name=str(payload.get("strategyName", payload.get("strategy_name", "Custom Strategy"))).strip(),
                symbol=str(payload["symbol"]).strip().upper(),
                benchmark=str(payload.get("benchmark", "S&P 500 (SPX)")).strip(),
                start_date=str(payload["startDate"]).strip(),
                end_date=str(payload["endDate"]).strip(),
                initial_capital=float(payload.get("initialCapital", payload.get("initial_capital", 100000.0))),
                commission_bps=float(payload.get("commissionBps", payload.get("commission_bps", 5.0))),
                slippage_bps=float(payload.get("slippageBps", payload.get("slippage_bps", 2.0))),
                metrics_json=metrics_json,
            )
            session.add(existing)
        else:
            existing.strategy_id = str(payload.get("strategyId", existing.strategy_id)).strip()
            existing.strategy_name = str(payload.get("strategyName", existing.strategy_name)).strip()
            existing.symbol = str(payload.get("symbol", existing.symbol)).strip().upper()
            existing.benchmark = str(payload.get("benchmark", existing.benchmark)).strip()
            existing.start_date = str(payload.get("startDate", existing.start_date)).strip()
            existing.end_date = str(payload.get("endDate", existing.end_date)).strip()
            existing.initial_capital = float(payload.get("initialCapital", existing.initial_capital))
            existing.commission_bps = float(payload.get("commissionBps", existing.commission_bps))
            existing.slippage_bps = float(payload.get("slippageBps", existing.slippage_bps))
            existing.metrics_json = metrics_json
        await session.flush()
        return existing.to_dict()
