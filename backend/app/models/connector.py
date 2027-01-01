"""
Financial Institution Connector Model (PostgreSQL / SQLite)
Stores broker/bank connector configurations, sync status, and anomaly flags.
"""

from typing import Any, Dict
from sqlalchemy import Boolean, Integer, String
from sqlalchemy.orm import Mapped, mapped_column

from app.core.database import Base
from app.models.base import TimestampMixin


class ConnectorModel(Base, TimestampMixin):
    __tablename__ = "connectors"

    id: Mapped[str] = mapped_column(String(64), primary_key=True)
    name: Mapped[str] = mapped_column(String(256), nullable=False)
    institution: Mapped[str] = mapped_column(String(128), nullable=False)
    status: Mapped[str] = mapped_column(String(64), default="Connected", nullable=False)
    connector_type: Mapped[str] = mapped_column(String(64), default="REST API", nullable=False)
    last_synced: Mapped[str] = mapped_column(String(64), default="Never", nullable=False)
    accounts_linked: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    has_anomaly: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)

    def to_dict(self) -> Dict[str, Any]:
        return {
            "id": self.id,
            "name": self.name,
            "institution": self.institution,
            "status": self.status,
            "type": self.connector_type,
            "lastSynced": self.last_synced,
            "accountsLinked": int(self.accounts_linked),
            "hasAnomaly": bool(self.has_anomaly),
        }
