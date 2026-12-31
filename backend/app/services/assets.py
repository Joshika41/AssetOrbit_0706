"""Asset Registry business rules and cross-tenant relationship validators."""

import uuid

from fastapi import HTTPException, status
from sqlmodel import Session, select

from app.models import (
    AssetCategory,
    AssetEvent,
    AssetEventType,
    OrganizationMember,
    get_datetime_utc,
)


def validate_category_in_org(
    session: Session,
    organization_id: uuid.UUID,
    category_id: uuid.UUID | None,
) -> AssetCategory | None:
    """Ensure a referenced asset category belongs to the same organization."""
    if category_id is None:
        return None
    cat = session.exec(
        select(AssetCategory).where(
            AssetCategory.id == category_id,
            AssetCategory.organization_id == organization_id,
        )
    ).first()
    if not cat:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Asset category does not belong to this organization",
        )
    return cat


def validate_custodian_in_org(
    session: Session,
    organization_id: uuid.UUID,
    custodian_user_id: uuid.UUID | None,
    *,
    lock: bool = False,
) -> OrganizationMember | None:
    """Ensure a referenced custodian is an active member of this organization."""
    if custodian_user_id is None:
        return None
    query = select(OrganizationMember).where(
        OrganizationMember.organization_id == organization_id,
        OrganizationMember.user_id == custodian_user_id,
        OrganizationMember.is_active.is_(True),  # type: ignore[attr-defined]
    )
    member = session.exec(query.with_for_update() if lock else query).first()
    if not member:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Custodian must be an active member of this organization",
        )
    return member


def record_asset_event(
    session: Session,
    *,
    organization_id: uuid.UUID,
    asset_id: uuid.UUID,
    actor_user_id: uuid.UUID,
    event_type: AssetEventType,
    summary: str,
) -> AssetEvent:
    """Append an immutable asset lifecycle event."""
    event = AssetEvent(
        organization_id=organization_id,
        asset_id=asset_id,
        actor_user_id=actor_user_id,
        event_type=event_type.value,
        summary=summary[:500],
        created_at=get_datetime_utc(),
    )
    session.add(event)
    return event
