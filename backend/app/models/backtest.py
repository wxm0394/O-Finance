"""
Quant Backtest Experiment Model (PostgreSQL / SQLite)
Stores persisted quantitative strategy backtest runs and performance metrics JSON.
"""

import json
from typing import Any, Dict
from sqlalchemy import Numeric, String, Text
from sqlalchemy.orm import Mapped, mapped_column

from app.core.database import Base
from app.models.base import TimestampMixin


class BacktestExperimentModel(Base, TimestampMixin):
    __tablename__ = "backtest_experiments"

    id: Mapped[str] = mapped_column(String(64), primary_key=True)
    strategy_id: Mapped[str] = mapped_column(String(64), index=True, nullable=False)
    strategy_name: Mapped[str] = mapped_column(String(256), nullable=False)
    symbol: Mapped[str] = mapped_column(String(32), index=True, nullable=False)
    benchmark: Mapped[str] = mapped_column(String(128), default="S&P 500 (SPX)", nullable=False)
    start_date: Mapped[str] = mapped_column(String(16), nullable=False)
    end_date: Mapped[str] = mapped_column(String(16), nullable=False)
    initial_capital: Mapped[float] = mapped_column(Numeric(18, 4), default=100000.0, nullable=False)
    commission_bps: Mapped[float] = mapped_column(Numeric(10, 4), default=5.0, nullable=False)
    slippage_bps: Mapped[float] = mapped_column(Numeric(10, 4), default=2.0, nullable=False)
    metrics_json: Mapped[str] = mapped_column(Text, default="{}", nullable=False)

    def to_dict(self) -> Dict[str, Any]:
        try:
            metrics = json.loads(self.metrics_json) if self.metrics_json else {}
        except (json.JSONDecodeError, TypeError):
            metrics = {}
        return {
            "id": self.id,
            "strategyId": self.strategy_id,
            "strategyName": self.strategy_name,
            "symbol": self.symbol,
            "benchmark": self.benchmark,
            "startDate": self.start_date,
            "endDate": self.end_date,
            "initialCapital": float(self.initial_capital),
            "commissionBps": float(self.commission_bps),
            "slippageBps": float(self.slippage_bps),
            "metrics": metrics,
        }
