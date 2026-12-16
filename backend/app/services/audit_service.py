"""
O-Finance Audit Service (P2.1.2.1 Hardened)
Provides automated, serialized, cryptographically chained audit logging.

Concurrency & Anti-Fork Guarantees:
1. PostgreSQL Transaction Advisory Lock: Acquires `pg_advisory_xact_lock(89420261104)`
   at transaction start so that even with an EMPTY table, concurrent workers are serialized.
2. Async Mutex Fallback: In-process `asyncio.Lock()` provides local task serialization.
3. Row-level Lock (FOR UPDATE): Queries latest record with `with_for_update()`.
4. Atomicity: Previous hash retrieval, hash calculation, entry insertion, and transaction commit
   occur within a single uninterrupted transaction boundary.

Security & Threat Model Disclosure:
1. ORM Protection: SQLAlchemy event listeners intercept normal ORM-level UPDATE and DELETE.
2. Raw SQL Limitation: ORM events CANNOT prevent direct raw SQL execution by high-privileged
   database roles (e.g. postgres superuser).
3. Recommended DB Protection: Production databases must enforce least privilege:
   - REVOKE UPDATE, DELETE ON audit_logs FROM ofinance_app_user;
   - GRANT INSERT, SELECT ON audit_logs TO ofinance_app_user;
   - Optional PostgreSQL trigger raising exception BEFORE UPDATE OR DELETE.
4. Cryptographic Chaining: Chaining using SHA-256 guarantees tamper-evidence (detection),
   but is not hardware WORM storage. Any offline modification will invalidate verify_database_chain().
"""

import asyncio
import logging
from typing import Dict, List, Optional, Sequence, Tuple
from sqlalchemy import select, text
from sqlalchemy.ext.asyncio import AsyncSession
from app.models.audit import AuditLogModel, compute_audit_hash

logger = logging.getLogger("ofinance.audit")


class AuditService:
    """
    Service managing append-only audit records with automated hash chaining
    and PostgreSQL advisory lock concurrency protection.
    """

    GENESIS_HASH: str = "0000000000000000000000000000000000000000000000000000000000000000"
    AUDIT_CHAIN_LOCK_ID: int = 89420261104  # 64-bit integer application lock key

    # In-process mutex for local async task serialization (fallback and test environments)
    _local_mutex: asyncio.Lock = asyncio.Lock()

    @classmethod
    async def append_entry(
        cls,
        session: AsyncSession,
        category: str,
        actor: str,
        action: str,
        target: str,
        severity: str = "INFO",
        details: Optional[Dict[str, object]] = None,
        custom_id: Optional[str] = None,
    ) -> AuditLogModel:
        """
        Appends a new audit record automatically chained to the tail of the log.
        Prevents genesis forks and concurrent head splits via PostgreSQL transaction-level
        advisory lock and row-level locks.
        """
        bind = session.bind
        dialect_name = bind.dialect.name if bind else ""
        is_postgres = dialect_name == "postgresql"

        # 1. Acquire PostgreSQL transaction-level advisory lock if running on PostgreSQL
        if is_postgres:
            try:
                await session.execute(
                    text("SELECT pg_advisory_xact_lock(:lock_id)"),
                    {"lock_id": cls.AUDIT_CHAIN_LOCK_ID},
                )
            except Exception as e:
                # CRITICAL SECURITY FIX: Advisory lock failure must fail-closed
                logger.error("Advisory lock acquisition failed: %s", str(e))
                raise RuntimeError(f"ADVISORY_LOCK_FAILURE: PostgreSQL advisory lock acquisition failed. Operation aborted for security.") from e

        # In non-PostgreSQL (e.g. SQLite / in-memory test databases), use local in-process mutex
        async with (cls._local_mutex if not is_postgres else asyncio.Lock()):

            # 2. Query latest audit log entry with row lock
            stmt = (
                select(AuditLogModel)
                .order_by(AuditLogModel.created_at.desc(), AuditLogModel.id.desc())
                .limit(1)
                .with_for_update()
            )
            res = await session.execute(stmt)
            latest_entry = res.scalar_one_or_none()

            prev_hash = latest_entry.verification_hash if latest_entry else cls.GENESIS_HASH

            # 3. Create cryptographically chained entry
            entry = AuditLogModel.create_entry(
                category=category,
                actor=actor,
                action=action,
                target=target,
                prev_hash=prev_hash,
                severity=severity,
                details=details,
                custom_id=custom_id,
            )

            session.add(entry)
            await session.flush()
            return entry

    @classmethod
    async def verify_database_chain_with_count(
        cls,
        session: AsyncSession,
    ) -> Tuple[bool, int, Optional[str]]:
        """
        Single-pass verification of the audit log hash chain returning
        (chain_verified, total_records, error_message) without duplicate table scans.
        """
        stmt = select(AuditLogModel).order_by(AuditLogModel.created_at.asc(), AuditLogModel.id.asc())
        res = await session.execute(stmt)
        entries = list(res.scalars().all())
        total_records = len(entries)

        if not entries:
            return True, 0, None

        first = entries[0]
        if first.prev_hash != cls.GENESIS_HASH:
            return (
                False,
                total_records,
                f"Genesis link invalid on entry {first.id}: prev_hash is '{first.prev_hash}', expected '{cls.GENESIS_HASH}'",
            )

        chain_verified, err = AuditLogModel.verify_chain(entries)
        return chain_verified, total_records, err

    @classmethod
    async def verify_database_chain(
        cls,
        session: AsyncSession,
    ) -> Tuple[bool, Optional[str]]:
        """
        Scans all audit log entries from database in chronological order
        and verifies:
        1. Every entry's hash integrity is intact.
        2. Every entry's prev_hash matches the preceding record's verification_hash.
        3. The first entry links to GENESIS_HASH.
        """
        chain_verified, _, err = await cls.verify_database_chain_with_count(session)
        return chain_verified, err
