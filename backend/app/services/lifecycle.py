"""Phase 3 lifecycle operations business rules and state machines."""

import calendar
import uuid
from datetime import datetime, timedelta

from fastapi import HTTPException, status
from sqlmodel import Session, col, select

from app.models import (
    Asset,
    AssetStatus,
    AssetTransfer,
    Inspection,
    InspectionOutcome,
    PreventiveIntervalUnit,
    TransferStatus,
    WorkOrder,
    WorkOrderStatus,
)


def compute_next_due_date(
    from_dt: datetime,
    interval_unit: PreventiveIntervalUnit,
    interval_value: int,
) -> datetime:
    """Calculate the next preventive maintenance due date."""
    if interval_unit == PreventiveIntervalUnit.daily:
        return from_dt + timedelta(days=interval_value)
    if interval_unit == PreventiveIntervalUnit.weekly:
        return from_dt + timedelta(weeks=interval_value)
    if interval_unit == PreventiveIntervalUnit.custom_days:
        return from_dt + timedelta(days=interval_value)

    # Monthly: advance calendar months with safe end-of-month clamping
    month_idx = from_dt.month - 1 + interval_value
    year = from_dt.year + month_idx // 12
    month = month_idx % 12 + 1
    last_day = calendar.monthrange(year, month)[1]
    day = min(from_dt.day, last_day)
    return from_dt.replace(year=year, month=month, day=day)


_ALLOWED_WO_TRANSITIONS: dict[WorkOrderStatus, set[WorkOrderStatus]] = {
    WorkOrderStatus.open: {
        WorkOrderStatus.in_progress,
        WorkOrderStatus.on_hold,
    },
    WorkOrderStatus.in_progress: {
        WorkOrderStatus.on_hold,
        WorkOrderStatus.resolved,
    },
    WorkOrderStatus.on_hold: {
        WorkOrderStatus.in_progress,
        WorkOrderStatus.resolved,
    },
    WorkOrderStatus.resolved: {
        WorkOrderStatus.verified,
        WorkOrderStatus.in_progress,
    },
    WorkOrderStatus.verified: {
        WorkOrderStatus.in_progress,
    },
}


def validate_work_order_transition(
    current: WorkOrderStatus,
    target: WorkOrderStatus,
    reopen_reason: str | None,
) -> None:
    """Enforce controlled work order transitions and require reason on reopen."""
    if current == target:
        return
    allowed = _ALLOWED_WO_TRANSITIONS.get(current, set())
    if target not in allowed:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Invalid work order transition: {current.value} -> {target.value}",
        )
    if (
        current in {WorkOrderStatus.resolved, WorkOrderStatus.verified}
        and target == WorkOrderStatus.in_progress
        and (not reopen_reason or not reopen_reason.strip())
    ):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="A reopen_reason is required when reopening a resolved or verified work order",
        )


ACTIVE_WORK_STATUSES = (
    WorkOrderStatus.open.value,
    WorkOrderStatus.in_progress.value,
    WorkOrderStatus.on_hold.value,
)


def operational_hold(orders: list[WorkOrder], failures: list[Inspection]) -> bool:
    """Shared return-to-service gate after a work order is verified."""
    return any(w.status in ACTIVE_WORK_STATUSES for w in orders) or any(
        i.linked_work_order_id is None for i in failures
    )


def has_blocking_operational_issues(
    session: Session,
    organization_id: uuid.UUID,
    asset_id: uuid.UUID,
    *,
    exclude_wo_id: uuid.UUID | None = None,
) -> bool:
    """Check for unresolved work orders or unlinked failed inspections."""
    open_wos = session.exec(
        select(WorkOrder).where(
            WorkOrder.organization_id == organization_id,
            WorkOrder.asset_id == asset_id,
            WorkOrder.status.in_(  # type: ignore[attr-defined]
                ACTIVE_WORK_STATUSES
            ),
        )
    ).all()
    failed_insp = session.exec(
        select(Inspection).where(
            Inspection.organization_id == organization_id,
            Inspection.asset_id == asset_id,
            Inspection.outcome == InspectionOutcome.fail.value,
            Inspection.linked_work_order_id.is_(None),  # type: ignore[union-attr]
        )
    ).first()
    return operational_hold(
        [w for w in open_wos if w.id != exclude_wo_id],
        [failed_insp] if failed_insp else [],
    )


def get_active_asset_or_400(
    session: Session,
    organization_id: uuid.UUID,
    asset_id: uuid.UUID,
    *,
    lock: bool = False,
) -> Asset:
    """Fetch an org-scoped asset and reject operational mutations on retired assets."""
    query = select(Asset).where(
        Asset.id == asset_id, Asset.organization_id == organization_id
    )
    asset = session.exec(query.with_for_update() if lock else query).first()
    if not asset:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND, detail="Asset not found"
        )
    if asset.status == AssetStatus.retired.value:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Retired assets cannot enter active operational workflows",
        )
    return asset


def ensure_asset_can_retire(session: Session, asset: Asset) -> None:
    orders = session.exec(
        select(WorkOrder.wo_number)
        .where(
            WorkOrder.organization_id == asset.organization_id,
            WorkOrder.asset_id == asset.id,
            WorkOrder.status != WorkOrderStatus.verified.value,
        )
        .order_by(col(WorkOrder.wo_number))
        .limit(4)
    ).all()
    transfers = session.exec(
        select(AssetTransfer.id)
        .where(
            AssetTransfer.organization_id == asset.organization_id,
            AssetTransfer.asset_id == asset.id,
            col(AssetTransfer.status).in_(
                [TransferStatus.pending.value, TransferStatus.approved.value]
            ),
        )
        .limit(4)
    ).all()
    blockers = []
    if orders:
        blockers.append("close or verify work orders " + ", ".join(orders))
    if transfers:
        blockers.append("receive, reject, or cancel outstanding transfers")
    if blockers:
        raise HTTPException(
            409, "Before retiring this asset, " + " and ".join(blockers) + "."
        )


def generate_wo_number(session: Session, organization_id: uuid.UUID) -> str:
    """Generate a unique sequential-style work order number per organization."""
    existing = session.exec(
        select(WorkOrder).where(WorkOrder.organization_id == organization_id)
    ).all()
    return f"WO-{len(existing) + 1:04d}"
