"""
Market Watchlist Item Model (PostgreSQL / SQLite)
Stores tracked ticker symbols, latest quote snapshot, and daily change percentage.
"""

from typing import Any, Dict
from sqlalchemy import Numeric, String
from sqlalchemy.orm import Mapped, mapped_column

from app.core.database import Base
from app.models.base import TimestampMixin


class WatchlistItemModel(Base, TimestampMixin):
    __tablename__ = "market_watchlist"

    symbol: Mapped[str] = mapped_column(String(32), primary_key=True)
    name: Mapped[str] = mapped_column(String(256), nullable=False)
    price: Mapped[float] = mapped_column(Numeric(18, 6), default=0.0, nullable=False)
    change_pct: Mapped[float] = mapped_column(Numeric(10, 4), default=0.0, nullable=False)
    currency: Mapped[str] = mapped_column(String(16), default="USD", nullable=False)

    def to_dict(self) -> Dict[str, Any]:
        return {
            "symbol": self.symbol,
            "name": self.name,
            "price": float(self.price),
            "changePct": float(self.change_pct),
            "currency": self.currency,
        }
