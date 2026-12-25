from __future__ import annotations

import logging
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, Query, status

from app.application.dto.responses import ActivityResponse, UsageResponse
from app.infrastructure.di.container import Container
from app.infrastructure.security.auth import get_current_claims

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/usage", tags=["usage"])


@router.get("", response_model=UsageResponse, summary="Current-month usage for org")
async def get_usage(
    claims: dict = Depends(get_current_claims),
    usage_service=Depends(Container.get_usage_service),
) -> UsageResponse:
    org_id_str = claims.get("org_id")
    if not org_id_str:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN, detail="No active organization"
        )
    result = await usage_service.get_monthly_usage(org_id=UUID(org_id_str))
    return UsageResponse(**result)


@router.get(
    "/activity", response_model=ActivityResponse, summary="Usage per day (UTC) for org"
)
async def get_activity(
    days: int = Query(28, ge=1, le=90),
    claims: dict = Depends(get_current_claims),
    usage_service=Depends(Container.get_usage_service),
) -> ActivityResponse:
    org_id_str = claims.get("org_id")
    if not org_id_str:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN, detail="No active organization"
        )
    items = await usage_service.get_daily_activity(org_id=UUID(org_id_str), days=days)
    return ActivityResponse(items=items)
