import uuid
from datetime import UTC
from decimal import Decimal
from typing import Any
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, status
from sqlmodel import col, select
from sqlmodel.sql.expression import SelectOfScalar

from app.api.deps import (
    OrgContext,
    SessionDep,
    VerifiedOrgContext,
    require_org_roles,
)
from app.models import (
    Asset,
    AssetEventType,
    AssetStatus,
    AssetTransfer,
    AssetTransferCancel,
    AssetTransferCreate,
    AssetTransferPublic,
    AssetTransfersPublic,
    Inspection,
    InspectionComplete,
    InspectionCreate,
    InspectionOutcome,
    InspectionPublic,
    InspectionsPublic,
    InspectionStatus,
    MaintenanceRecord,
    MaintenanceRecordPublic,
    MaintenanceRecordsPublic,
    MaintenanceRecordStatus,
    OrganizationRole,
    PreventiveIntervalUnit,
    PreventiveSchedule,
    PreventiveScheduleComplete,
    PreventiveScheduleCreate,
    PreventiveSchedulePublic,
    PreventiveSchedulesPublic,
    TransferStatus,
    User,
    WorkOrder,
    WorkOrderCreate,
    WorkOrderPriority,
    WorkOrderPublic,
    WorkOrdersPublic,
    WorkOrderStatus,
    WorkOrderUpdate,
    get_datetime_utc,
)
from app.services.assets import record_asset_event, validate_custodian_in_org
from app.services.costs import require_asset_currency
from app.services.lifecycle import (
    compute_next_due_date,
    generate_wo_number,
    get_active_asset_or_400,
    has_blocking_operational_issues,
    validate_work_order_transition,
)
from app.services.organizations import (
    validate_department_in_org,
    validate_site_in_org,
)

router = APIRouter(prefix="/organizations/{org_id}", tags=["lifecycle"])

AdminOrAssetManagerCtx = Depends(
    require_org_roles(OrganizationRole.admin, OrganizationRole.asset_manager)
)
OpsExecutionCtx = Depends(
    require_org_roles(
        OrganizationRole.admin,
        OrganizationRole.asset_manager,
        OrganizationRole.technician,
    )
)
TransferApprovalCtx = Depends(
    require_org_roles(
        OrganizationRole.admin,
        OrganizationRole.asset_manager,
        OrganizationRole.department_manager,
    )
)


def _department_assets(ctx: OrgContext) -> SelectOfScalar[UUID]:
    if ctx.membership.department_id is None:
        raise HTTPException(404, "Department unavailable")
    return select(col(Asset.id)).where(
        Asset.organization_id == ctx.organization.id,
        Asset.department_id == ctx.membership.department_id,
    )


# ---------------------------------------------------------------------------
# Preventive Maintenance
# ---------------------------------------------------------------------------


@router.get("/preventive-schedules", response_model=PreventiveSchedulesPublic)
def list_preventive_schedules(
    session: SessionDep,
    ctx: VerifiedOrgContext,
    asset_id: uuid.UUID | None = None,
) -> Any:
    query = select(PreventiveSchedule).where(
        PreventiveSchedule.organization_id == ctx.organization.id
    )
    if ctx.role == OrganizationRole.department_manager:
        query = query.where(
            col(PreventiveSchedule.asset_id).in_(_department_assets(ctx))
        )
    if asset_id is not None:
        query = query.where(PreventiveSchedule.asset_id == asset_id)
    rows = session.exec(
        query.order_by(PreventiveSchedule.next_due_date.asc())  # type: ignore[attr-defined]
    ).all()
    data = [PreventiveSchedulePublic.model_validate(r) for r in rows]
    return PreventiveSchedulesPublic(data=data, count=len(data))


@router.post(
    "/preventive-schedules",
    response_model=PreventiveSchedulePublic,
    status_code=status.HTTP_201_CREATED,
)
def create_preventive_schedule(
    *,
    session: SessionDep,
    body: PreventiveScheduleCreate,
    ctx: OrgContext = AdminOrAssetManagerCtx,
) -> Any:
    get_active_asset_or_400(session, ctx.organization.id, body.asset_id, lock=True)
    validate_custodian_in_org(session, ctx.organization.id, body.assigned_to_user_id)
    now = get_datetime_utc()
    schedule = PreventiveSchedule(
        organization_id=ctx.organization.id,
        asset_id=body.asset_id,
        title=body.title.strip(),
        instructions=body.instructions.strip() if body.instructions else None,
        checklist_json=body.checklist_json,
        interval_unit=body.interval_unit.value,
        interval_value=body.interval_value,
        next_due_date=body.next_due_date,
        assigned_to_user_id=body.assigned_to_user_id,
        created_by_user_id=ctx.user.id,
        created_at=now,
        updated_at=now,
    )
    session.add(schedule)
    session.commit()
    session.refresh(schedule)
    return schedule


@router.post(
    "/preventive-schedules/{schedule_id}/complete",
    response_model=MaintenanceRecordPublic,
)
def complete_preventive_schedule(
    *,
    schedule_id: uuid.UUID,
    session: SessionDep,
    body: PreventiveScheduleComplete,
    ctx: OrgContext = OpsExecutionCtx,
) -> Any:
    schedule = session.exec(
        select(PreventiveSchedule).where(
            PreventiveSchedule.id == schedule_id,
            PreventiveSchedule.organization_id == ctx.organization.id,
        )
    ).first()
    if not schedule:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Preventive schedule not found",
        )

    asset = get_active_asset_or_400(
        session, ctx.organization.id, schedule.asset_id, lock=True
    )
    session.refresh(schedule, with_for_update=True)
    if not schedule.is_active:
        raise HTTPException(409, "Preventive schedule is inactive")
    currency = require_asset_currency(asset, body.currency)
    notes = body.notes.strip() or None if body.notes else None
    expected = body.expected_due_date
    if expected != schedule.next_due_date:
        previous = session.exec(
            select(MaintenanceRecord).where(
                MaintenanceRecord.organization_id == ctx.organization.id,
                MaintenanceRecord.schedule_id == schedule.id,
                MaintenanceRecord.due_date == expected,
                MaintenanceRecord.status == MaintenanceRecordStatus.completed.value,
            )
        ).first()
        if (
            previous
            and previous.notes == notes
            and previous.currency == currency
            and (
                Decimal(str(previous.expense_amount))
                if previous.expense_amount is not None
                else None
            )
            == body.expense_amount
        ):
            return previous
        raise HTTPException(
            409,
            "This maintenance occurrence has changed. Refresh the schedule before completing it.",
        )

    now = get_datetime_utc()
    record = MaintenanceRecord(
        organization_id=ctx.organization.id,
        asset_id=schedule.asset_id,
        schedule_id=schedule.id,
        title=schedule.title,
        status=MaintenanceRecordStatus.completed.value,
        due_date=schedule.next_due_date,
        completed_at=now,
        performed_by_user_id=ctx.user.id,
        notes=notes,
        expense_amount=float(body.expense_amount)
        if body.expense_amount is not None
        else None,
        currency=currency,
        created_at=now,
        updated_at=now,
    )
    session.add(record)

    schedule.last_completed_at = now
    schedule.next_due_date = compute_next_due_date(
        max(now, schedule.next_due_date.astimezone(UTC)),
        PreventiveIntervalUnit(schedule.interval_unit),
        schedule.interval_value,
    )
    schedule.updated_at = now
    session.add(schedule)

    record_asset_event(
        session,
        organization_id=ctx.organization.id,
        asset_id=schedule.asset_id,
        actor_user_id=ctx.user.id,
        event_type=AssetEventType.maintenance_completed,
        summary=f"Completed preventive maintenance: {schedule.title}",
    )

    session.commit()
    session.refresh(record)
    return record


@router.get("/maintenance-records", response_model=MaintenanceRecordsPublic)
def list_maintenance_records(
    session: SessionDep,
    ctx: VerifiedOrgContext,
    asset_id: uuid.UUID | None = None,
) -> Any:
    query = select(MaintenanceRecord).where(
        MaintenanceRecord.organization_id == ctx.organization.id
    )
    if ctx.role == OrganizationRole.department_manager:
        query = query.where(
            col(MaintenanceRecord.asset_id).in_(_department_assets(ctx))
        )
    if asset_id is not None:
        query = query.where(MaintenanceRecord.asset_id == asset_id)
    rows = session.exec(
        query.order_by(MaintenanceRecord.due_date.desc())  # type: ignore[attr-defined]
    ).all()
    data = [MaintenanceRecordPublic.model_validate(r) for r in rows]
    return MaintenanceRecordsPublic(data=data, count=len(data))


# ---------------------------------------------------------------------------
# Corrective Work Orders
# ---------------------------------------------------------------------------


@router.get("/work-orders", response_model=WorkOrdersPublic)
def list_work_orders(
    session: SessionDep,
    ctx: VerifiedOrgContext,
    asset_id: uuid.UUID | None = None,
) -> Any:
    query = (
        select(WorkOrder, User.full_name)
        .join(User, col(User.id) == col(WorkOrder.assigned_to_user_id), isouter=True)
        .where(WorkOrder.organization_id == ctx.organization.id)
    )
    if ctx.role == OrganizationRole.department_manager:
        query = query.where(col(WorkOrder.asset_id).in_(_department_assets(ctx)))
    if asset_id is not None:
        query = query.where(WorkOrder.asset_id == asset_id)
    rows = session.exec(
        query.order_by(WorkOrder.created_at.desc())  # type: ignore[attr-defined]
    ).all()
    data = [
        WorkOrderPublic.model_validate(order, update={"assigned_to_name": name})
        for order, name in rows
    ]
    return WorkOrdersPublic(data=data, count=len(data))


@router.post(
    "/work-orders",
    response_model=WorkOrderPublic,
    status_code=status.HTTP_201_CREATED,
)
def create_work_order(
    *,
    session: SessionDep,
    body: WorkOrderCreate,
    ctx: OrgContext = OpsExecutionCtx,
) -> Any:
    asset = get_active_asset_or_400(
        session, ctx.organization.id, body.asset_id, lock=True
    )
    if body.assigned_to_user_id is not None and ctx.role == OrganizationRole.technician:
        raise HTTPException(
            403, "Only Administrators and Asset Managers can assign work orders"
        )
    _validate_work_order_assignee(
        session, ctx.organization.id, body.assigned_to_user_id
    )

    now = get_datetime_utc()
    wo = WorkOrder(
        organization_id=ctx.organization.id,
        asset_id=asset.id,
        wo_number=generate_wo_number(session, ctx.organization.id),
        title=body.title.strip(),
        description=body.description.strip(),
        priority=body.priority.value,
        status=WorkOrderStatus.open.value,
        assigned_to_user_id=body.assigned_to_user_id,
        due_date=body.due_date,
        sla_deadline=body.sla_deadline,
        currency=asset.currency,
        created_by_user_id=ctx.user.id,
        assigned_at=now if body.assigned_to_user_id else None,
        created_at=now,
        updated_at=now,
    )
    session.add(wo)
    session.flush()

    record_asset_event(
        session,
        organization_id=ctx.organization.id,
        asset_id=asset.id,
        actor_user_id=ctx.user.id,
        event_type=AssetEventType.work_order_created,
        summary=f"Work order {wo.wo_number} opened: {wo.title}",
    )

    session.commit()
    session.refresh(wo)
    return wo


def _validate_work_order_assignee(
    session: SessionDep, organization_id: UUID, user_id: UUID | None
) -> None:
    member = validate_custodian_in_org(session, organization_id, user_id)
    if member and member.role not in {
        OrganizationRole.admin,
        OrganizationRole.asset_manager,
        OrganizationRole.technician,
    }:
        raise HTTPException(
            422, "Choose an active member who can execute maintenance work."
        )


@router.patch("/work-orders/{wo_id}", response_model=WorkOrderPublic)
def update_work_order(
    *,
    wo_id: uuid.UUID,
    session: SessionDep,
    body: WorkOrderUpdate,
    ctx: OrgContext = OpsExecutionCtx,
) -> Any:
    wo = session.exec(
        select(WorkOrder).where(
            WorkOrder.id == wo_id,
            WorkOrder.organization_id == ctx.organization.id,
        )
    ).first()
    if not wo:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND, detail="Work order not found"
        )

    asset = get_active_asset_or_400(
        session, ctx.organization.id, wo.asset_id, lock=True
    )
    session.refresh(wo, with_for_update=True)
    update_data = body.model_dump(exclude_unset=True, exclude={"currency"})
    if body.currency is not None or "expense_amount" in update_data:
        currency = require_asset_currency(asset, body.currency)
        if "expense_amount" in update_data:
            if wo.expense_amount is not None and wo.currency.upper() != currency:
                raise HTTPException(
                    409,
                    "This work order has a historical expense in another currency. Review it before changing the amount.",
                )
            update_data["expense_amount"] = (
                float(body.expense_amount) if body.expense_amount is not None else None
            )
            update_data["currency"] = currency
    now = get_datetime_utc()

    if (
        ctx.role == OrganizationRole.technician
        and wo.assigned_to_user_id is not None
        and wo.assigned_to_user_id != ctx.user.id
    ):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Technicians can only update work orders assigned to them",
        )

    if "assigned_to_user_id" in update_data:
        if ctx.role not in {
            OrganizationRole.admin,
            OrganizationRole.asset_manager,
        }:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Only Administrators and Asset Managers can reassign work orders",
            )
        _validate_work_order_assignee(
            session, ctx.organization.id, update_data["assigned_to_user_id"]
        )
        wo.assigned_at = now if update_data["assigned_to_user_id"] else None

    reopen_reason = None
    if "status" in update_data and update_data["status"] is not None:
        current_st = WorkOrderStatus(wo.status)
        next_st = update_data["status"]
        if next_st == WorkOrderStatus.verified and ctx.role not in {
            OrganizationRole.admin,
            OrganizationRole.asset_manager,
        }:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Only Administrators and Asset Managers can verify work orders",
            )

        validate_work_order_transition(
            current_st, next_st, update_data.get("reopen_reason")
        )
        if current_st in {WorkOrderStatus.resolved, WorkOrderStatus.verified} and next_st == WorkOrderStatus.in_progress:
            reopen_reason = (body.reopen_reason or "").strip()
        update_data["status"] = next_st.value

        if next_st == WorkOrderStatus.in_progress and wo.started_at is None:
            wo.started_at = now
        elif next_st == WorkOrderStatus.resolved:
            wo.resolved_at = now
        elif next_st == WorkOrderStatus.verified:
            wo.verified_at = now
            if (
                asset.status == AssetStatus.in_maintenance.value
                and not has_blocking_operational_issues(
                    session,
                    ctx.organization.id,
                    asset.id,
                    exclude_wo_id=wo.id,
                )
            ):
                asset.status = AssetStatus.active.value
                asset.updated_at = now
                session.add(asset)

    if "priority" in update_data and update_data["priority"] is not None:
        update_data["priority"] = update_data["priority"].value

    update_data.pop("reopen_reason", None)
    wo.sqlmodel_update(update_data)
    wo.updated_at = now
    session.add(wo)

    summary = f"Work order {wo.wo_number} status: {wo.status}"
    if reopen_reason:
        summary += f". Reopened: {reopen_reason}"
    record_asset_event(
        session,
        organization_id=ctx.organization.id,
        asset_id=wo.asset_id,
        actor_user_id=ctx.user.id,
        event_type=AssetEventType.work_order_updated,
        summary=summary,
    )

    session.commit()
    session.refresh(wo)
    return wo


# ---------------------------------------------------------------------------
# Asset Inspections
# ---------------------------------------------------------------------------


@router.get("/inspections", response_model=InspectionsPublic)
def list_inspections(
    session: SessionDep,
    ctx: VerifiedOrgContext,
    asset_id: uuid.UUID | None = None,
) -> Any:
    query = select(Inspection).where(Inspection.organization_id == ctx.organization.id)
    if ctx.role == OrganizationRole.department_manager:
        query = query.where(col(Inspection.asset_id).in_(_department_assets(ctx)))
    if asset_id is not None:
        query = query.where(Inspection.asset_id == asset_id)
    rows = session.exec(
        query.order_by(Inspection.created_at.desc())  # type: ignore[attr-defined]
    ).all()
    data = [InspectionPublic.model_validate(r) for r in rows]
    return InspectionsPublic(data=data, count=len(data))


@router.post(
    "/inspections",
    response_model=InspectionPublic,
    status_code=status.HTTP_201_CREATED,
)
def create_inspection(
    *,
    session: SessionDep,
    body: InspectionCreate,
    ctx: OrgContext = OpsExecutionCtx,
) -> Any:
    get_active_asset_or_400(session, ctx.organization.id, body.asset_id, lock=True)
    validate_custodian_in_org(session, ctx.organization.id, body.inspector_user_id)
    now = get_datetime_utc()
    insp = Inspection(
        organization_id=ctx.organization.id,
        asset_id=body.asset_id,
        title=body.title.strip(),
        inspector_user_id=body.inspector_user_id or ctx.user.id,
        status=InspectionStatus.scheduled.value,
        checklist_json=body.checklist_json,
        created_by_user_id=ctx.user.id,
        created_at=now,
        updated_at=now,
    )
    session.add(insp)
    session.commit()
    session.refresh(insp)
    return insp


@router.post("/inspections/{inspection_id}/complete", response_model=InspectionPublic)
def complete_inspection(
    *,
    inspection_id: uuid.UUID,
    session: SessionDep,
    body: InspectionComplete,
    ctx: OrgContext = OpsExecutionCtx,
) -> Any:
    insp = session.exec(
        select(Inspection)
        .where(
            Inspection.id == inspection_id,
            Inspection.organization_id == ctx.organization.id,
        )
        .with_for_update()
    ).first()
    if not insp:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND, detail="Inspection not found"
        )

    if insp.status == InspectionStatus.completed.value:
        raise HTTPException(409, "Inspection is already completed")
    get_active_asset_or_400(session, ctx.organization.id, insp.asset_id, lock=True)

    now = get_datetime_utc()
    insp.status = InspectionStatus.completed.value
    insp.outcome = body.outcome.value
    if body.checklist_json is not None:
        insp.checklist_json = body.checklist_json
    insp.findings = body.findings.strip() if body.findings else None
    insp.follow_up_notes = (
        body.follow_up_notes.strip() if body.follow_up_notes else None
    )
    insp.completed_at = now
    insp.updated_at = now
    session.add(insp)

    record_asset_event(
        session,
        organization_id=ctx.organization.id,
        asset_id=insp.asset_id,
        actor_user_id=ctx.user.id,
        event_type=AssetEventType.inspection_completed,
        summary=f"Inspection '{insp.title}' completed ({body.outcome.value.upper()})",
    )

    session.commit()
    session.refresh(insp)
    return insp


@router.post(
    "/inspections/{inspection_id}/convert-to-work-order",
    response_model=WorkOrderPublic,
)
def convert_failed_inspection_to_work_order(
    inspection_id: uuid.UUID,
    session: SessionDep,
    ctx: OrgContext = OpsExecutionCtx,
) -> Any:
    """Idempotently convert a failed inspection into a linked corrective work order."""
    insp = session.exec(
        select(Inspection)
        .where(
            Inspection.id == inspection_id,
            Inspection.organization_id == ctx.organization.id,
        )
        .with_for_update()
    ).first()
    if not insp:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND, detail="Inspection not found"
        )
    if insp.outcome != InspectionOutcome.fail.value:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Only failed inspections can be converted to a corrective work order",
        )

    if insp.linked_work_order_id is not None:
        existing_wo = session.get(WorkOrder, insp.linked_work_order_id)
        if existing_wo:
            return existing_wo
    asset = get_active_asset_or_400(
        session, ctx.organization.id, insp.asset_id, lock=True
    )

    now = get_datetime_utc()
    wo = WorkOrder(
        organization_id=ctx.organization.id,
        asset_id=insp.asset_id,
        wo_number=generate_wo_number(session, ctx.organization.id),
        title=f"Follow-up: {insp.title}",
        description=insp.findings
        or insp.follow_up_notes
        or "Corrective action from failed inspection",
        priority=WorkOrderPriority.high.value,
        status=WorkOrderStatus.open.value,
        source_inspection_id=insp.id,
        currency=asset.currency,
        created_by_user_id=ctx.user.id,
        created_at=now,
        updated_at=now,
    )
    session.add(wo)
    session.flush()

    insp.linked_work_order_id = wo.id
    insp.updated_at = now
    session.add(insp)

    record_asset_event(
        session,
        organization_id=ctx.organization.id,
        asset_id=insp.asset_id,
        actor_user_id=ctx.user.id,
        event_type=AssetEventType.work_order_created,
        summary=f"Work order {wo.wo_number} created from failed inspection",
    )

    session.commit()
    session.refresh(wo)
    return wo


# ---------------------------------------------------------------------------
# Asset Transfers
# ---------------------------------------------------------------------------


@router.get("/transfers", response_model=AssetTransfersPublic)
def list_transfers(
    session: SessionDep,
    ctx: VerifiedOrgContext,
    asset_id: uuid.UUID | None = None,
) -> Any:
    query = select(AssetTransfer).where(
        AssetTransfer.organization_id == ctx.organization.id
    )
    if ctx.role == OrganizationRole.department_manager:
        query = query.where(col(AssetTransfer.asset_id).in_(_department_assets(ctx)))
    if asset_id is not None:
        query = query.where(AssetTransfer.asset_id == asset_id)
    rows = session.exec(
        query.order_by(AssetTransfer.created_at.desc())  # type: ignore[attr-defined]
    ).all()
    data = [AssetTransferPublic.model_validate(r) for r in rows]
    return AssetTransfersPublic(data=data, count=len(data))


@router.post(
    "/transfers",
    response_model=AssetTransferPublic,
    status_code=status.HTTP_201_CREATED,
)
def request_transfer(
    *,
    session: SessionDep,
    body: AssetTransferCreate,
    ctx: OrgContext = TransferApprovalCtx,
) -> Any:
    asset = get_active_asset_or_400(
        session, ctx.organization.id, body.asset_id, lock=True
    )
    if ctx.role == OrganizationRole.department_manager and (
        ctx.membership.department_id is None
        or asset.department_id != ctx.membership.department_id
    ):
        raise HTTPException(404, "Asset not found")
    validate_site_in_org(session, ctx.organization.id, body.to_site_id)
    validate_department_in_org(session, ctx.organization.id, body.to_department_id)
    validate_custodian_in_org(session, ctx.organization.id, body.to_custodian_user_id)

    site_changed = body.to_site_id is not None and body.to_site_id != asset.site_id
    dept_changed = (
        body.to_department_id is not None
        and body.to_department_id != asset.department_id
    )
    custodian_changed = (
        body.to_custodian_user_id is not None
        and body.to_custodian_user_id != asset.custodian_user_id
    )
    if not (site_changed or dept_changed or custodian_changed):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Transfer must change at least one of site, department, or custodian",
        )

    duplicate = session.exec(
        select(col(AssetTransfer.id))
        .where(
            AssetTransfer.organization_id == ctx.organization.id,
            AssetTransfer.asset_id == asset.id,
            col(AssetTransfer.status).in_(
                [TransferStatus.pending.value, TransferStatus.approved.value]
            ),
            AssetTransfer.from_site_id == asset.site_id,
            AssetTransfer.from_department_id == asset.department_id,
            AssetTransfer.from_custodian_user_id == asset.custodian_user_id,
            AssetTransfer.to_site_id == body.to_site_id,
            AssetTransfer.to_department_id == body.to_department_id,
            AssetTransfer.to_custodian_user_id == body.to_custodian_user_id,
        )
        .limit(1)
    ).first()
    if duplicate is not None:
        raise HTTPException(409, "This transfer is already pending or approved")

    now = get_datetime_utc()
    transfer = AssetTransfer(
        organization_id=ctx.organization.id,
        asset_id=asset.id,
        from_site_id=asset.site_id,
        from_department_id=asset.department_id,
        from_custodian_user_id=asset.custodian_user_id,
        custodian_snapshot_recorded=True,
        destination_custodian_requested=body.to_custodian_user_id is not None,
        to_site_id=body.to_site_id,
        to_department_id=body.to_department_id,
        to_custodian_user_id=body.to_custodian_user_id,
        reason=body.reason.strip(),
        status=TransferStatus.pending.value,
        requested_by_user_id=ctx.user.id,
        created_at=now,
        updated_at=now,
    )
    session.add(transfer)

    record_asset_event(
        session,
        organization_id=ctx.organization.id,
        asset_id=asset.id,
        actor_user_id=ctx.user.id,
        event_type=AssetEventType.transfer_requested,
        summary=f"Asset transfer requested: {transfer.reason}",
    )

    session.commit()
    session.refresh(transfer)
    return transfer


@router.post("/transfers/{transfer_id}/approve", response_model=AssetTransferPublic)
def approve_transfer(
    transfer_id: uuid.UUID,
    session: SessionDep,
    ctx: OrgContext = TransferApprovalCtx,
) -> Any:
    query = select(AssetTransfer).where(
        AssetTransfer.id == transfer_id,
        AssetTransfer.organization_id == ctx.organization.id,
    )
    if ctx.role == OrganizationRole.department_manager:
        query = query.where(col(AssetTransfer.asset_id).in_(_department_assets(ctx)))
    transfer = session.exec(query.with_for_update()).first()
    if not transfer:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND, detail="Transfer not found"
        )
    if transfer.status != TransferStatus.pending.value:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Only pending transfers can be approved",
        )

    now = get_datetime_utc()
    transfer.status = TransferStatus.approved.value
    transfer.approved_by_user_id = ctx.user.id
    transfer.approved_at = now
    transfer.updated_at = now
    session.add(transfer)

    record_asset_event(
        session,
        organization_id=ctx.organization.id,
        asset_id=transfer.asset_id,
        actor_user_id=ctx.user.id,
        event_type=AssetEventType.transfer_approved,
        summary="Asset transfer approved",
    )

    session.commit()
    session.refresh(transfer)
    return transfer


@router.post("/transfers/{transfer_id}/reject", response_model=AssetTransferPublic)
def reject_transfer(
    transfer_id: uuid.UUID,
    session: SessionDep,
    ctx: OrgContext = TransferApprovalCtx,
) -> Any:
    query = select(AssetTransfer).where(
        AssetTransfer.id == transfer_id,
        AssetTransfer.organization_id == ctx.organization.id,
    )
    if ctx.role == OrganizationRole.department_manager:
        query = query.where(col(AssetTransfer.asset_id).in_(_department_assets(ctx)))
    transfer = session.exec(query.with_for_update()).first()
    if not transfer:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND, detail="Transfer not found"
        )
    if transfer.status != TransferStatus.pending.value:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Only pending transfers can be rejected",
        )

    now = get_datetime_utc()
    transfer.status = TransferStatus.rejected.value
    transfer.approved_by_user_id = ctx.user.id
    transfer.updated_at = now
    session.add(transfer)

    record_asset_event(
        session,
        organization_id=ctx.organization.id,
        asset_id=transfer.asset_id,
        actor_user_id=ctx.user.id,
        event_type=AssetEventType.transfer_rejected,
        summary="Asset transfer rejected",
    )

    session.commit()
    session.refresh(transfer)
    return transfer


@router.post("/transfers/{transfer_id}/receive", response_model=AssetTransferPublic)
def receive_transfer(
    transfer_id: uuid.UUID,
    session: SessionDep,
    ctx: OrgContext = OpsExecutionCtx,
) -> Any:
    """Acknowledge receipt and atomically update the asset's site/department/custodian."""
    query = select(AssetTransfer).where(
        AssetTransfer.id == transfer_id,
        AssetTransfer.organization_id == ctx.organization.id,
    )
    if ctx.role == OrganizationRole.department_manager:
        query = query.where(col(AssetTransfer.asset_id).in_(_department_assets(ctx)))
    transfer = session.exec(query.with_for_update()).first()
    if not transfer:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND, detail="Transfer not found"
        )
    if transfer.status != TransferStatus.approved.value:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Only approved transfers can be received",
        )

    asset = get_active_asset_or_400(
        session, ctx.organization.id, transfer.asset_id, lock=True
    )
    if (asset.site_id, asset.department_id) != (
        transfer.from_site_id,
        transfer.from_department_id,
    ):
        raise HTTPException(409, "Asset location changed after the transfer request")
    if transfer.destination_custodian_requested and transfer.to_custodian_user_id is None:
        raise HTTPException(409, "The destination custodian is no longer available. Cancel and submit a new transfer.")
    if transfer.to_custodian_user_id is not None:
        if (
            not transfer.custodian_snapshot_recorded
            or asset.custodian_user_id != transfer.from_custodian_user_id
        ):
            raise HTTPException(
                409,
                "The original custodian cannot be confirmed. Cancel and submit a new transfer.",
            )
        validate_custodian_in_org(
            session, ctx.organization.id, transfer.to_custodian_user_id, lock=True
        )
    validate_site_in_org(session, ctx.organization.id, transfer.to_site_id)
    validate_department_in_org(session, ctx.organization.id, transfer.to_department_id)
    now = get_datetime_utc()
    if transfer.to_site_id is not None:
        asset.site_id = transfer.to_site_id
    if transfer.to_department_id is not None:
        asset.department_id = transfer.to_department_id
    if transfer.to_custodian_user_id is not None:
        asset.custodian_user_id = transfer.to_custodian_user_id
    asset.updated_at = now
    session.add(asset)

    transfer.status = TransferStatus.completed.value
    transfer.received_by_user_id = ctx.user.id
    transfer.completed_at = now
    transfer.updated_at = now
    session.add(transfer)

    record_asset_event(
        session,
        organization_id=ctx.organization.id,
        asset_id=asset.id,
        actor_user_id=ctx.user.id,
        event_type=AssetEventType.transfer_completed,
        summary="Asset transfer received and location updated",
    )

    session.commit()
    session.refresh(transfer)
    return transfer


@router.post("/transfers/{transfer_id}/cancel", response_model=AssetTransferPublic)
def cancel_transfer(
    transfer_id: uuid.UUID,
    body: AssetTransferCancel,
    session: SessionDep,
    ctx: OrgContext = AdminOrAssetManagerCtx,
) -> Any:
    """Close an approved transfer without changing the asset or its approval history."""
    transfer = session.exec(
        select(AssetTransfer)
        .where(
            AssetTransfer.id == transfer_id,
            AssetTransfer.organization_id == ctx.organization.id,
        )
        .with_for_update()
    ).first()
    if not transfer:
        raise HTTPException(404, "Transfer not found")
    if transfer.status != TransferStatus.approved.value:
        raise HTTPException(409, "Only approved transfers can be cancelled")
    reason = body.reason.strip()
    if len(reason) < 2:
        raise HTTPException(422, "Enter a reason for cancelling the transfer")
    transfer.status = TransferStatus.cancelled.value
    transfer.cancellation_reason = reason
    transfer.updated_at = get_datetime_utc()
    session.add(transfer)
    record_asset_event(
        session,
        organization_id=ctx.organization.id,
        asset_id=transfer.asset_id,
        actor_user_id=ctx.user.id,
        event_type=AssetEventType.transfer_cancelled,
        summary=f"Asset transfer cancelled: {reason}",
    )
    session.commit()
    session.refresh(transfer)
    return transfer
