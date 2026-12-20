"""Idempotent Phase 3 demo data seeder (preventive schedules, WOs, inspections, transfers)."""

from datetime import UTC, datetime, timedelta

from sqlmodel import Session, select

from app.models import (
    Asset,
    AssetEvent,
    AssetEventType,
    AssetTransfer,
    Inspection,
    InspectionOutcome,
    InspectionStatus,
    MaintenanceRecord,
    MaintenanceRecordStatus,
    Organization,
    PreventiveIntervalUnit,
    PreventiveSchedule,
    Site,
    TransferStatus,
    User,
    WorkOrder,
    WorkOrderPriority,
    WorkOrderStatus,
    get_datetime_utc,
)


def seed_org_lifecycle(
    session: Session,
    org: Organization,
    owner: User,
) -> None:
    """Idempotently seed preventive schedules, WOs, inspections, and transfers."""
    existing_wo = session.exec(
        select(WorkOrder).where(WorkOrder.organization_id == org.id)
    ).first()
    if existing_wo:
        return

    assets = session.exec(
        select(Asset).where(Asset.organization_id == org.id)
    ).all()
    if len(assets) < 4:
        return

    sites = session.exec(
        select(Site).where(Site.organization_id == org.id)
    ).all()
    now = get_datetime_utc()
    today = datetime.now(UTC)
    a0, a1, a2, a3 = assets[0], assets[1], assets[2], assets[3]

    # 1. Preventive Maintenance Schedules (upcoming, overdue, completed)
    sched_upcoming = PreventiveSchedule(
        organization_id=org.id,
        asset_id=a0.id,
        title="Quarterly Precision Calibration & Lubrication",
        instructions="Verify spindle runout, lubricate linear rails, inspect coolant filter.",
        interval_unit=PreventiveIntervalUnit.monthly.value,
        interval_value=3,
        next_due_date=today + timedelta(days=12),
        assigned_to_user_id=owner.id,
        created_by_user_id=owner.id,
        created_at=now,
        updated_at=now,
    )
    sched_overdue = PreventiveSchedule(
        organization_id=org.id,
        asset_id=a1.id,
        title="Monthly Filter & Thermal Inspection",
        instructions="Replace intake filter and log thermal camera baseline.",
        interval_unit=PreventiveIntervalUnit.monthly.value,
        interval_value=1,
        next_due_date=today - timedelta(days=4),
        last_completed_at=today - timedelta(days=34),
        assigned_to_user_id=owner.id,
        created_by_user_id=owner.id,
        created_at=now,
        updated_at=now,
    )
    session.add(sched_upcoming)
    session.add(sched_overdue)
    session.flush()

    session.add(
        MaintenanceRecord(
            organization_id=org.id,
            asset_id=a1.id,
            schedule_id=sched_overdue.id,
            title="Monthly Filter & Thermal Inspection",
            status=MaintenanceRecordStatus.completed.value,
            due_date=today - timedelta(days=34),
            completed_at=today - timedelta(days=34),
            performed_by_user_id=owner.id,
            notes="Completed filter swap; no thermal anomalies.",
            expense_amount=420.0,
            currency="USD",
            created_at=now,
            updated_at=now,
        )
    )
    session.add(
        AssetEvent(
            organization_id=org.id,
            asset_id=a1.id,
            actor_user_id=owner.id,
            event_type=AssetEventType.maintenance_completed.value,
            summary="Completed preventive maintenance: Monthly Filter & Thermal Inspection",
            created_at=today - timedelta(days=34),
        )
    )

    # 2. Corrective Work Orders across valid statuses
    wo_open = WorkOrder(
        organization_id=org.id,
        asset_id=a2.id,
        wo_number="WO-0001",
        title="Bearing vibration above threshold",
        description="Operator reported elevated harmonic vibration during high-RPM cycle.",
        priority=WorkOrderPriority.high.value,
        status=WorkOrderStatus.open.value,
        due_date=today + timedelta(days=3),
        sla_deadline=today + timedelta(days=5),
        created_by_user_id=owner.id,
        created_at=now - timedelta(days=1),
        updated_at=now - timedelta(days=1),
    )
    wo_in_progress = WorkOrder(
        organization_id=org.id,
        asset_id=a1.id,
        wo_number="WO-0002",
        title="Coolant pressure regulator replacement",
        description="Pressure drops below 40 PSI under sustained load.",
        priority=WorkOrderPriority.critical.value,
        status=WorkOrderStatus.in_progress.value,
        assigned_to_user_id=owner.id,
        assigned_at=now - timedelta(days=2),
        started_at=now - timedelta(days=1),
        due_date=today + timedelta(days=1),
        created_by_user_id=owner.id,
        created_at=now - timedelta(days=2),
        updated_at=now - timedelta(days=1),
    )
    wo_verified = WorkOrder(
        organization_id=org.id,
        asset_id=a0.id,
        wo_number="WO-0003",
        title="Safety interlock sensor realignment",
        description="Door interlock switch intermittent fault.",
        priority=WorkOrderPriority.medium.value,
        status=WorkOrderStatus.verified.value,
        assigned_to_user_id=owner.id,
        diagnosis="Loose mounting bracket on guard door.",
        resolution_notes="Realigned bracket, torqued fasteners, verified E-stop loop.",
        expense_amount=185.0,
        currency="USD",
        assigned_at=now - timedelta(days=10),
        started_at=now - timedelta(days=9),
        resolved_at=now - timedelta(days=8),
        verified_at=now - timedelta(days=7),
        created_by_user_id=owner.id,
        created_at=now - timedelta(days=10),
        updated_at=now - timedelta(days=7),
    )
    session.add(wo_open)
    session.add(wo_in_progress)
    session.add(wo_verified)
    session.flush()

    # 3. Inspections (passed & failed)
    session.add(
        Inspection(
            organization_id=org.id,
            asset_id=a0.id,
            title="Annual Safety & Guarding Inspection",
            inspector_user_id=owner.id,
            status=InspectionStatus.completed.value,
            outcome=InspectionOutcome.pass_.value,
            findings="All interlocks, emergency stops, and guards verified.",
            completed_at=today - timedelta(days=7),
            created_by_user_id=owner.id,
            created_at=now - timedelta(days=7),
            updated_at=now - timedelta(days=7),
        )
    )
    session.add(
        Inspection(
            organization_id=org.id,
            asset_id=a2.id,
            title="Vibration & Alignment Check",
            inspector_user_id=owner.id,
            status=InspectionStatus.completed.value,
            outcome=InspectionOutcome.fail.value,
            findings="Spindle bearing vibration exceeded baseline; linked to WO-0001.",
            linked_work_order_id=wo_open.id,
            completed_at=today - timedelta(days=1),
            created_by_user_id=owner.id,
            created_at=now - timedelta(days=1),
            updated_at=now - timedelta(days=1),
        )
    )

    # 4. Transfers (pending & completed)
    target_site_id = sites[-1].id if sites else a3.site_id
    session.add(
        AssetTransfer(
            organization_id=org.id,
            asset_id=a3.id,
            from_site_id=a3.site_id,
            from_department_id=a3.department_id,
            to_site_id=target_site_id,
            to_department_id=a3.department_id,
            to_custodian_user_id=owner.id,
            reason="Reallocate backup unit for scheduled turnaround",
            status=TransferStatus.pending.value,
            requested_by_user_id=owner.id,
            created_at=now - timedelta(hours=6),
            updated_at=now - timedelta(hours=6),
        )
    )
    session.add(
        AssetTransfer(
            organization_id=org.id,
            asset_id=a0.id,
            from_site_id=a0.site_id,
            from_department_id=a0.department_id,
            to_site_id=a0.site_id,
            to_department_id=a0.department_id,
            to_custodian_user_id=owner.id,
            reason="Initial commissioning handover to operations",
            status=TransferStatus.completed.value,
            requested_by_user_id=owner.id,
            approved_by_user_id=owner.id,
            received_by_user_id=owner.id,
            approved_at=now - timedelta(days=20),
            completed_at=now - timedelta(days=19),
            created_at=now - timedelta(days=21),
            updated_at=now - timedelta(days=19),
        )
    )
