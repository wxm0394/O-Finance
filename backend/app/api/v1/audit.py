"""
O-Finance Audit API Endpoints (/api/v1/audit)
Provides cryptographic audit trail retrieval and chain verification.
"""

import json
from typing import Optional
from fastapi import APIRouter, Depends, Query
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.database import get_db_session
from app.models.audit import AuditLogModel
from app.schemas.audit import AuditLogDto, AuditVerifyResponseDto
from app.services.audit_service import AuditService

router = APIRouter(prefix="/audit", tags=["Audit"])


@router.get(
    "/logs",
    response_model=list[AuditLogDto],
    summary="Get Audit Logs",
    description="Returns the append-only SHA-256 cryptographic audit trail from the database.",
)
async def get_audit_logs(
    limit: Optional[int] = Query(default=None, ge=1, le=1000, description="Optional page size"),
    offset: int = Query(default=0, ge=0, description="Optional pagination offset"),
    session: AsyncSession = Depends(get_db_session),
) -> list[AuditLogDto]:
    stmt = select(AuditLogModel).order_by(
        AuditLogModel.created_at.asc(), AuditLogModel.id.asc()
    )
    if offset:
        stmt = stmt.offset(offset)
    if limit is not None:
        stmt = stmt.limit(limit)
    res = await session.execute(stmt)
    entries = res.scalars().all()

    result = []
    for entry in entries:
        details_dict = None
        if entry.details_json:
            try:
                details_dict = json.loads(entry.details_json)
            except Exception:
                details_dict = None

        result.append(
            AuditLogDto(
                id=entry.id,
                created_at=entry.created_at,
                category=entry.category,
                actor=entry.actor,
                action=entry.action,
                target=entry.target,
                prev_hash=entry.prev_hash,
                verification_hash=entry.verification_hash,
                severity=entry.severity,
                details=details_dict,
            )
        )

    return result


@router.get(
    "/verify",
    response_model=AuditVerifyResponseDto,
    summary="Verify Audit Chain",
    description="Returns chain verification status and total record count from AuditService.verify_database_chain().",
)
async def verify_audit_chain(
    session: AsyncSession = Depends(get_db_session),
) -> AuditVerifyResponseDto:
    chain_verified, total_records, verification_message = (
        await AuditService.verify_database_chain_with_count(session)
    )

    return AuditVerifyResponseDto(
        chain_verified=chain_verified,
        total_records=total_records if chain_verified else 0,
        verification_message=verification_message,
    )