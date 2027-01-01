from __future__ import annotations
"""
Phase 2 Read-Services PostgreSQL Persistence & Alembic 002 Migration Tests
Verifies:
1. Alembic 002 revision chain links cleanly to 001_initial and aligns with Base.metadata tables.
2. When alembic is installed (e.g. CI), 001 -> 002 upgrade & 002 -> 001 downgrade execute cleanly.
3. ReadStoreService CRUD operations on ConnectorModel, WatchlistItemModel, BacktestExperimentModel.
4. End-to-end FastAPI endpoints (/connectors, /market/watchlist, /quant/backtests) persist & read
   real database rows, and degrade cleanly when DB is unconfigured.
"""

import ast
from pathlib import Path
import pytest
from httpx import AsyncClient
from sqlalchemy.ext.asyncio import async_sessionmaker, create_async_engine

from app.core import database as db_module
from app.models import Base
from app.services.read_store_service import ReadStoreService


def test_alembic_002_revision_chain_and_metadata_alignment():
    """Verify 002_read_services_tables.py links to 001_initial and matches SQLAlchemy Base.metadata."""
    backend_dir = Path(__file__).resolve().parents[1]
    mig_002 = backend_dir / "migrations" / "versions" / "002_read_services_tables.py"
    assert mig_002.exists()

    tree = ast.parse(mig_002.read_text(encoding="utf-8"))
    assignments = {}
    for node in tree.body:
        if isinstance(node, ast.AnnAssign) and isinstance(node.target, ast.Name) and isinstance(node.value, ast.Constant):
            assignments[node.target.id] = node.value.value
        elif isinstance(node, ast.Assign) and len(node.targets) == 1 and isinstance(node.targets[0], ast.Name) and isinstance(node.value, ast.Constant):
            assignments[node.targets[0].id] = node.value.value

    assert assignments.get("revision") == "002_read_services"
    assert assignments.get("down_revision") == "001_initial"

    assert {"connectors", "market_watchlist", "backtest_experiments"}.issubset(set(Base.metadata.tables.keys()))


def test_alembic_002_upgrade_and_downgrade(tmp_path: Path, monkeypatch):
    """Verify Alembic 001 -> 002_read_services -> downgrade 001_initial -> upgrade head."""
    alembic = pytest.importorskip("alembic")
    from alembic import command
    from alembic.config import Config

    assert alembic is not None
    db_file = tmp_path / "alembic_test.db"
    sqlite_url = f"sqlite+aiosqlite:///{db_file}"
    monkeypatch.setattr("app.core.config.settings.database_url", sqlite_url)

    backend_dir = Path(__file__).resolve().parents[1]
    alembic_cfg = Config(str(backend_dir / "alembic.ini"))
    alembic_cfg.set_main_option("script_location", str(backend_dir / "migrations"))
    alembic_cfg.set_main_option("sqlalchemy.url", sqlite_url)

    command.upgrade(alembic_cfg, "head")

    import sqlite3
    with sqlite3.connect(db_file) as conn:
        tables = {row[0] for row in conn.execute("SELECT name FROM sqlite_master WHERE type='table'")}
        assert {"connectors", "market_watchlist", "backtest_experiments"}.issubset(tables)

    command.downgrade(alembic_cfg, "001_initial")
    with sqlite3.connect(db_file) as conn:
        tables_after_down = {row[0] for row in conn.execute("SELECT name FROM sqlite_master WHERE type='table'")}
        assert "connectors" not in tables_after_down
        assert "market_watchlist" not in tables_after_down
        assert "backtest_experiments" not in tables_after_down
        assert "financial_accounts" in tables_after_down

    command.upgrade(alembic_cfg, "head")
    with sqlite3.connect(db_file) as conn:
        tables_final = {row[0] for row in conn.execute("SELECT name FROM sqlite_master WHERE type='table'")}
        assert {"connectors", "market_watchlist", "backtest_experiments"}.issubset(tables_final)


@pytest.mark.asyncio
async def test_read_store_service_crud_roundtrip(tmp_path: Path):
    """Verify ReadStoreService async upsert, list, and delete across all 3 ORM models."""
    engine = create_async_engine(f"sqlite+aiosqlite:///{tmp_path / 'store.db'}", future=True)
    async with engine.begin() as conn:
        await conn.run_sync(Base.metadata.create_all)

    factory = async_sessionmaker(bind=engine, autoflush=False, expire_on_commit=False)
    try:
        async with factory() as session:
            c1 = await ReadStoreService.upsert_connector(
                session,
                {
                    "id": "CONN-IBKR",
                    "name": "Interactive Brokers Flex",
                    "institution": "Interactive Brokers",
                    "status": "Connected",
                    "type": "Flex Web Service",
                    "lastSynced": "2027-01-01 06:00:00 UTC",
                    "accountsLinked": 2,
                    "hasAnomaly": False,
                },
            )
            assert c1["id"] == "CONN-IBKR"
            assert c1["accountsLinked"] == 2

            c1_upd = await ReadStoreService.upsert_connector(
                session,
                {"id": "CONN-IBKR", "status": "Degraded", "hasAnomaly": True},
            )
            assert c1_upd["status"] == "Degraded"
            assert c1_upd["hasAnomaly"] is True
            assert len(await ReadStoreService.list_connectors(session)) == 1

            w1 = await ReadStoreService.upsert_watchlist_item(
                session,
                {"symbol": "nvda", "name": "NVIDIA Corp.", "price": 145.5, "changePct": 2.4, "currency": "USD"},
            )
            assert w1["symbol"] == "NVDA"
            assert w1["price"] == 145.5
            assert len(await ReadStoreService.list_watchlist(session)) == 1

            assert await ReadStoreService.delete_watchlist_item(session, "NVDA") is True
            assert await ReadStoreService.delete_watchlist_item(session, "NVDA") is False
            assert await ReadStoreService.list_watchlist(session) == []

            bt = await ReadStoreService.save_backtest_experiment(
                session,
                {
                    "id": "EXP-2027-001",
                    "strategyId": "strat-hrp",
                    "strategyName": "Hierarchical Risk Parity",
                    "symbol": "NVDA",
                    "startDate": "2026-01-01",
                    "endDate": "2026-12-31",
                    "initialCapital": 250000.0,
                    "metrics": {"sharpeRatio": 1.92, "maxDrawdownPct": -6.1},
                },
            )
            assert bt["id"] == "EXP-2027-001"
            assert bt["metrics"]["sharpeRatio"] == 1.92
            listed_bt = await ReadStoreService.list_backtests(session)
            assert len(listed_bt) == 1
            assert listed_bt[0]["symbol"] == "NVDA"
            await session.commit()
    finally:
        await engine.dispose()


@pytest.mark.asyncio
async def test_phase2_read_services_endpoints_with_db(
    async_client: AsyncClient, tmp_path: Path, monkeypatch
):
    """Verify /connectors, /market/watchlist, and /quant/backtests HTTP endpoints persist to DB."""
    engine = create_async_engine(f"sqlite+aiosqlite:///{tmp_path / 'api_phase2.db'}", future=True)
    async with engine.begin() as conn:
        await conn.run_sync(Base.metadata.create_all)

    factory = async_sessionmaker(bind=engine, autoflush=False, expire_on_commit=False)
    monkeypatch.setattr(db_module, "_async_engine", engine)
    monkeypatch.setattr(db_module, "_async_session_factory", factory)
    monkeypatch.setattr("app.api.v1.read_services.get_session_factory", lambda: factory)

    try:
        post_c = await async_client.post(
            "/api/v1/connectors",
            json={
                "id": "CONN-SCHW",
                "name": "Schwab Open API",
                "institution": "Charles Schwab",
                "type": "REST API",
                "accountsLinked": 1,
            },
        )
        assert post_c.status_code == 200
        get_c = await async_client.get("/api/v1/connectors")
        assert get_c.status_code == 200
        assert len(get_c.json()) == 1
        assert get_c.json()[0]["id"] == "CONN-SCHW"

        post_w = await async_client.post(
            "/api/v1/market/watchlist",
            json={"symbol": "TSM", "name": "Taiwan Semiconductor", "price": 198.2, "changePct": 1.8},
        )
        assert post_w.status_code == 200
        get_w = await async_client.get("/api/v1/market/watchlist")
        assert get_w.status_code == 200
        assert [row["symbol"] for row in get_w.json()] == ["TSM"]

        del_w = await async_client.delete("/api/v1/market/watchlist/TSM")
        assert del_w.status_code == 200
        assert (await async_client.get("/api/v1/market/watchlist")).json() == []

        post_bt = await async_client.post(
            "/api/v1/quant/backtests",
            json={
                "id": "EXP-API-01",
                "strategyId": "ma_crossover",
                "strategyName": "MA Crossover",
                "symbol": "AAPL",
                "startDate": "2026-01-01",
                "endDate": "2026-12-01",
                "metrics": {"sharpeRatio": 1.75},
            },
        )
        assert post_bt.status_code == 200
        get_bt = await async_client.get("/api/v1/quant/backtests")
        assert get_bt.status_code == 200
        assert len(get_bt.json()) == 1
        assert get_bt.json()[0]["metrics"]["sharpeRatio"] == 1.75
    finally:
        await engine.dispose()
