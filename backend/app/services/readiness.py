"""Deterministic, explainable Readiness Intelligence Engine (Phase 5)."""

import uuid
from dataclasses import dataclass, field
from datetime import UTC, datetime, timedelta

from sqlmodel import Session, col, select

from app.models import (
    Asset,
    AssetCriticality,
    AssetReadinessPublic,
    AssetStatus,
    Inspection,
    InspectionOutcome,
    PreventiveSchedule,
    ReadinessFinding,
    ReadinessState,
    WorkOrder,
    WorkOrderPriority,
    WorkOrderStatus,
)
from app.services.compliance import (
    AssetComplianceFacts,
    get_asset_compliance_facts,
    get_organization_compliance_facts,
)
from app.services.lifecycle import ACTIVE_WORK_STATUSES

READINESS_POLICY_VERSION = "readiness-policy-v1"
UPCOMING_MAINTENANCE_WINDOW_DAYS = 14


def evaluate_asset_readiness(
    session: Session,
    organization_id: uuid.UUID,
    asset: Asset,
    *,
    now: datetime | None = None,
) -> AssetReadinessPublic:
    """Evaluate deterministic operational readiness for a single asset."""
    current = now or datetime.now(UTC)
    records = load_readiness(session, organization_id, asset, current)
    return assess(asset, records, current)


@dataclass
class ReadinessRecords:
    compliance: AssetComplianceFacts
    orders: list[WorkOrder] = field(default_factory=list)
    failures: list[Inspection] = field(default_factory=list)
    schedules: list[PreventiveSchedule] = field(default_factory=list)
    passed: int = 0


def load_readiness(
    session: Session,
    organization_id: uuid.UUID,
    asset: Asset,
    current: datetime,
    compliance: AssetComplianceFacts | None = None,
) -> ReadinessRecords:
    if asset.status == AssetStatus.retired:
        return ReadinessRecords(AssetComplianceFacts(asset.id, [], [], [], [], []))
    orders = session.exec(
        select(WorkOrder).where(
            WorkOrder.organization_id == organization_id,
            WorkOrder.asset_id == asset.id,
        )
    ).all()
    failures = session.exec(
        select(Inspection).where(
            Inspection.organization_id == organization_id,
            Inspection.asset_id == asset.id,
            Inspection.outcome == InspectionOutcome.fail.value,
        )
    ).all()
    schedules = session.exec(
        select(PreventiveSchedule).where(
            PreventiveSchedule.organization_id == organization_id,
            PreventiveSchedule.asset_id == asset.id,
            col(PreventiveSchedule.is_active).is_(True),
        )
    ).all()
    facts = compliance or get_asset_compliance_facts(
        session, organization_id, asset, now=current
    )
    passed = session.exec(
        select(Inspection).where(
            Inspection.organization_id == organization_id,
            Inspection.asset_id == asset.id,
            Inspection.outcome == InspectionOutcome.pass_.value,
        )
    ).all()
    return ReadinessRecords(
        facts, list(orders), list(failures), list(schedules), len(passed)
    )


def assess(
    asset: Asset, records: ReadinessRecords, current: datetime
) -> AssetReadinessPublic:
    """Apply the single-asset policy without database access."""
    criticality = AssetCriticality(asset.criticality)
    lifecycle = AssetStatus(asset.status)

    if lifecycle == AssetStatus.retired:
        return AssetReadinessPublic(
            asset_id=asset.id,
            asset_code=asset.asset_code,
            asset_name=asset.name,
            lifecycle_status=lifecycle,
            criticality=criticality,
            state=ReadinessState.not_applicable,
            evaluated_at=current,
            policy_version=READINESS_POLICY_VERSION,
            blockers=[],
            warnings=[],
            supporting_evidence=["Asset lifecycle status is Retired."],
            explanation="Retired assets are excluded from operational readiness.",
        )

    blockers: list[ReadinessFinding] = []
    warnings: list[ReadinessFinding] = []
    evidence: list[str] = []

    # 1. Work Orders
    open_wos = [wo for wo in records.orders if wo.status in ACTIVE_WORK_STATUSES]
    for wo in open_wos:
        is_blocker = (
            wo.priority == WorkOrderPriority.critical.value
            or lifecycle == AssetStatus.in_maintenance
        )
        finding = ReadinessFinding(
            record_type="work_order",
            record_id=wo.id,
            asset_id=asset.id,
            asset_code=asset.asset_code,
            asset_name=asset.name,
            asset_criticality=criticality,
            severity="blocker" if is_blocker else "warning",
            title=f"{wo.wo_number}: {wo.title}",
            detail=f"Priority {wo.priority} · Status {wo.status}",
            due_date=wo.due_date,
            recommended_action="Resolve and verify corrective work order",
            destination_route="/maintenance",
        )
        if is_blocker:
            blockers.append(finding)
        else:
            warnings.append(finding)

    # 1b. Asset in_maintenance without an active work order
    if lifecycle == AssetStatus.in_maintenance and len(open_wos) == 0:
        blockers.append(
            ReadinessFinding(
                record_type="asset",
                record_id=asset.id,
                asset_id=asset.id,
                asset_code=asset.asset_code,
                asset_name=asset.name,
                asset_criticality=criticality,
                severity="blocker",
                title="Asset in maintenance without an active work order",
                detail="Lifecycle status is in_maintenance but no open corrective work order is linked.",
                recommended_action="Create or verify a work order before returning asset to active service",
                destination_route="/maintenance",
            )
        )

    # 2. Failed inspections (unlinked OR linked to an unverified work order)
    verified = {wo.id for wo in records.orders if wo.status == WorkOrderStatus.verified}
    for insp in records.failures:
        is_cleared = insp.linked_work_order_id in verified
        if is_cleared:
            continue
        blockers.append(
            ReadinessFinding(
                record_type="inspection",
                record_id=insp.id,
                asset_id=asset.id,
                asset_code=asset.asset_code,
                asset_name=asset.name,
                asset_criticality=criticality,
                severity="blocker",
                title=f"Failed inspection: {insp.title}",
                detail=insp.findings or "Unresolved failed inspection (linked work order not yet verified)",
                due_date=insp.completed_at,
                recommended_action="Convert failed inspection to work order and verify closure",
                destination_route="/maintenance",
            )
        )

    # 3. Preventive Maintenance Schedules
    schedules = records.schedules
    for sched in schedules:
        due = (
            sched.next_due_date.replace(tzinfo=UTC)
            if sched.next_due_date.tzinfo is None
            else sched.next_due_date
        )
        if due < current:
            is_crit = criticality == AssetCriticality.critical
            finding = ReadinessFinding(
                record_type="preventive_schedule",
                record_id=sched.id,
                asset_id=asset.id,
                asset_code=asset.asset_code,
                asset_name=asset.name,
                asset_criticality=criticality,
                severity="blocker" if is_crit else "warning",
                title=f"Overdue maintenance: {sched.title}",
                detail=f"Due {due.date().isoformat()}",
                due_date=due,
                recommended_action="Complete preventive maintenance occurrence",
                destination_route="/maintenance",
            )
            if is_crit:
                blockers.append(finding)
            else:
                warnings.append(finding)
        elif due <= current + timedelta(days=UPCOMING_MAINTENANCE_WINDOW_DAYS):
            warnings.append(
                ReadinessFinding(
                    record_type="preventive_schedule",
                    record_id=sched.id,
                    asset_id=asset.id,
                    asset_code=asset.asset_code,
                    asset_name=asset.name,
                    asset_criticality=criticality,
                    severity="warning",
                    title=f"Upcoming maintenance: {sched.title}",
                    detail=f"Due {due.date().isoformat()}",
                    due_date=due,
                    recommended_action="Schedule and complete preventive maintenance",
                    destination_route="/maintenance",
                )
            )
        else:
            evidence.append(f"Schedule '{sched.title}' current until {due.date().isoformat()}.")

    # 4. Compliance Facts (reusing Phase 4 AssetComplianceFacts contract)
    comp = records.compliance
    for req_id in comp.missing_mandatory_ids:
        blockers.append(
            ReadinessFinding(
                record_type="compliance_requirement",
                record_id=req_id,
                asset_id=asset.id,
                asset_code=asset.asset_code,
                asset_name=asset.name,
                asset_criticality=criticality,
                severity="blocker",
                title="Missing mandatory compliance evidence",
                detail="No supporting document uploaded for mandatory requirement",
                recommended_action="Upload and verify compliance document",
                destination_route=f"/assets/{asset.id}",
            )
        )
    for req_id in comp.expired_mandatory_ids:
        blockers.append(
            ReadinessFinding(
                record_type="compliance_requirement",
                record_id=req_id,
                asset_id=asset.id,
                asset_code=asset.asset_code,
                asset_name=asset.name,
                asset_criticality=criticality,
                severity="blocker",
                title="Expired mandatory compliance certificate",
                detail="Mandatory compliance evidence has passed its expiry date",
                recommended_action="Renew and verify expired certificate",
                destination_route="/compliance",
            )
        )
    for req_id in comp.unverified_or_rejected_mandatory_ids:
        blockers.append(
            ReadinessFinding(
                record_type="compliance_requirement",
                record_id=req_id,
                asset_id=asset.id,
                asset_code=asset.asset_code,
                asset_name=asset.name,
                asset_criticality=criticality,
                severity="blocker",
                title="Unverified or rejected mandatory evidence",
                detail="Mandatory document requires authorized verification",
                recommended_action="Review and verify compliance document",
                destination_route="/compliance",
            )
        )
    for req_id in comp.expiring_soon_ids:
        warnings.append(
            ReadinessFinding(
                record_type="compliance_requirement",
                record_id=req_id,
                asset_id=asset.id,
                asset_code=asset.asset_code,
                asset_name=asset.name,
                asset_criticality=criticality,
                severity="warning",
                title="Compliance certificate expiring soon",
                detail="Certificate is within configured expiry warning window",
                recommended_action="Prepare renewal document",
                destination_route="/compliance",
            )
        )
    if comp.valid_verified_ids:
        evidence.append(
            f"{len(comp.valid_verified_ids)} verified compliance requirement(s) valid."
        )

    # 5. Determine overall state
    completed_inspections = records.passed
    if completed_inspections:
        evidence.append(
            f"{completed_inspections} passed inspection(s) recorded."
        )

    has_assessment_data = bool(
        lifecycle != AssetStatus.draft
        and (
            schedules
            or comp.valid_verified_ids
            or comp.expiring_soon_ids
            or completed_inspections
        )
    )

    if blockers:
        state = ReadinessState.not_ready
        explanation = f"{len(blockers)} blocker(s) prevent operational readiness."
    elif warnings:
        state = ReadinessState.attention_required
        explanation = f"{len(warnings)} warning(s) require attention."
    elif not has_assessment_data:
        state = ReadinessState.insufficient_evidence
        explanation = "No preventive schedules, inspections, or compliance requirements recorded yet."
    else:
        state = ReadinessState.ready
        explanation = "All assessed maintenance, inspection, and compliance checks are satisfied."

    return AssetReadinessPublic(
        asset_id=asset.id,
        asset_code=asset.asset_code,
        asset_name=asset.name,
        lifecycle_status=lifecycle,
        criticality=criticality,
        state=state,
        evaluated_at=current,
        policy_version=READINESS_POLICY_VERSION,
        blockers=blockers,
        warnings=warnings,
        supporting_evidence=evidence,
        explanation=explanation,
    )


def evaluate_organization_readiness(
    session: Session,
    organization_id: uuid.UUID,
    assets: list[Asset],
    *,
    now: datetime | None = None,
) -> list[AssetReadinessPublic]:
    """Batch-prefetch org-scoped work orders, inspections, and schedules to avoid N+1 queries."""
    if not assets:
        return []
    current = now or datetime.now(UTC)
    asset_ids = {a.id for a in assets}

    all_wos = session.exec(
        select(WorkOrder).where(WorkOrder.organization_id == organization_id)
    ).all()
    wos_by_id = {wo.id: wo for wo in all_wos}
    open_wos_by_asset: dict[uuid.UUID, list[WorkOrder]] = {}
    for wo in all_wos:
        if wo.asset_id in asset_ids and wo.status in (
            WorkOrderStatus.open.value,
            WorkOrderStatus.in_progress.value,
            WorkOrderStatus.on_hold.value,
        ):
            open_wos_by_asset.setdefault(wo.asset_id, []).append(wo)

    all_insps = session.exec(
        select(Inspection).where(Inspection.organization_id == organization_id)
    ).all()
    failed_insps_by_asset: dict[uuid.UUID, list[Inspection]] = {}
    passed_insps_by_asset: dict[uuid.UUID, list[Inspection]] = {}
    for insp in all_insps:
        if insp.asset_id not in asset_ids:
            continue
        if insp.outcome == InspectionOutcome.fail.value:
            failed_insps_by_asset.setdefault(insp.asset_id, []).append(insp)
        elif insp.outcome == InspectionOutcome.pass_.value:
            passed_insps_by_asset.setdefault(insp.asset_id, []).append(insp)

    all_scheds = session.exec(
        select(PreventiveSchedule).where(
            PreventiveSchedule.organization_id == organization_id,
            PreventiveSchedule.is_active.is_(True),  # type: ignore[attr-defined]
        )
    ).all()
    scheds_by_asset: dict[uuid.UUID, list[PreventiveSchedule]] = {}
    for sc in all_scheds:
        if sc.asset_id in asset_ids:
            scheds_by_asset.setdefault(sc.asset_id, []).append(sc)

    comp_facts_by_asset = get_organization_compliance_facts(
        session, organization_id, assets, now=current
    )

    results: list[AssetReadinessPublic] = []
    for asset in assets:
        lifecycle = AssetStatus(asset.status)
        criticality = AssetCriticality(asset.criticality)
        if lifecycle == AssetStatus.retired:
            results.append(
                AssetReadinessPublic(
                    asset_id=asset.id,
                    asset_code=asset.asset_code,
                    asset_name=asset.name,
                    lifecycle_status=lifecycle,
                    criticality=criticality,
                    state=ReadinessState.not_applicable,
                    evaluated_at=current,
                    policy_version=READINESS_POLICY_VERSION,
                    blockers=[],
                    warnings=[],
                    supporting_evidence=["Asset is retired from operational service."],
                    explanation="Retired assets are excluded from operational readiness.",
                )
            )
            continue

        blockers: list[ReadinessFinding] = []
        warnings: list[ReadinessFinding] = []
        evidence: list[str] = []

        open_wos = open_wos_by_asset.get(asset.id, [])
        for wo in open_wos:
            is_blocker = wo.priority in (
                WorkOrderPriority.critical.value,
                WorkOrderPriority.high.value,
            )
            finding = ReadinessFinding(
                record_type="work_order",
                record_id=wo.id,
                asset_id=asset.id,
                asset_code=asset.asset_code,
                asset_name=asset.name,
                asset_criticality=criticality,
                severity="blocker" if is_blocker else "warning",
                title=f"{wo.wo_number}: {wo.title}",
                detail=f"Priority {wo.priority} · Status {wo.status}",
                due_date=wo.due_date,
                recommended_action="Resolve and verify corrective work order",
                destination_route="/maintenance",
            )
            (blockers if is_blocker else warnings).append(finding)

        if lifecycle == AssetStatus.in_maintenance and len(open_wos) == 0:
            blockers.append(
                ReadinessFinding(
                    record_type="asset",
                    record_id=asset.id,
                    asset_id=asset.id,
                    asset_code=asset.asset_code,
                    asset_name=asset.name,
                    asset_criticality=criticality,
                    severity="blocker",
                    title="Asset in maintenance without an active work order",
                    detail="Lifecycle status is in_maintenance but no open corrective work order is linked.",
                    recommended_action="Create or verify a work order before returning asset to active service",
                    destination_route="/maintenance",
                )
            )

        for insp in failed_insps_by_asset.get(asset.id, []):
            linked_wo = (
                wos_by_id.get(insp.linked_work_order_id)
                if insp.linked_work_order_id is not None
                else None
            )
            if linked_wo is not None and linked_wo.status == WorkOrderStatus.verified.value:
                continue
            blockers.append(
                ReadinessFinding(
                    record_type="inspection",
                    record_id=insp.id,
                    asset_id=asset.id,
                    asset_code=asset.asset_code,
                    asset_name=asset.name,
                    asset_criticality=criticality,
                    severity="blocker",
                    title=f"Failed inspection: {insp.title}",
                    detail=insp.findings or "Unresolved failed inspection (linked work order not yet verified)",
                    due_date=insp.completed_at,
                    recommended_action="Convert failed inspection to work order and verify closure",
                    destination_route="/maintenance",
                )
            )

        schedules = scheds_by_asset.get(asset.id, [])
        for sched in schedules:
            due = (
                sched.next_due_date.replace(tzinfo=UTC)
                if sched.next_due_date.tzinfo is None
                else sched.next_due_date
            )
            if due < current:
                is_crit = criticality == AssetCriticality.critical
                finding = ReadinessFinding(
                    record_type="preventive_schedule",
                    record_id=sched.id,
                    asset_id=asset.id,
                    asset_code=asset.asset_code,
                    asset_name=asset.name,
                    asset_criticality=criticality,
                    severity="blocker" if is_crit else "warning",
                    title=f"Overdue PM: {sched.title}",
                    detail=f"Scheduled due {due.strftime('%Y-%m-%d')}",
                    due_date=due,
                    recommended_action="Execute preventive maintenance",
                    destination_route="/maintenance",
                )
                (blockers if is_crit else warnings).append(finding)
            elif due <= current + timedelta(days=7):
                warnings.append(
                    ReadinessFinding(
                        record_type="preventive_schedule",
                        record_id=sched.id,
                        asset_id=asset.id,
                        asset_code=asset.asset_code,
                        asset_name=asset.name,
                        asset_criticality=criticality,
                        severity="warning",
                        title=f"Upcoming PM: {sched.title}",
                        detail=f"Due {due.strftime('%Y-%m-%d')}",
                        due_date=due,
                        recommended_action="Schedule preventive maintenance",
                        destination_route="/maintenance",
                    )
                )
            else:
                evidence.append(f"PM schedule '{sched.title}' is current.")

        comp = comp_facts_by_asset.get(
            asset.id,
            AssetComplianceFacts(
                asset_id=asset.id,
                missing_mandatory_ids=[],
                expired_mandatory_ids=[],
                unverified_or_rejected_mandatory_ids=[],
                expiring_soon_ids=[],
                valid_verified_ids=[],
            ),
        )
        for req_id in comp.missing_mandatory_ids:
            blockers.append(
                ReadinessFinding(
                    record_type="compliance_requirement",
                    record_id=req_id,
                    asset_id=asset.id,
                    asset_code=asset.asset_code,
                    asset_name=asset.name,
                    asset_criticality=criticality,
                    severity="blocker",
                    title="Missing mandatory compliance evidence",
                    detail="Required compliance document has not been uploaded",
                    recommended_action="Upload and verify compliance document",
                    destination_route="/compliance",
                )
            )
        for req_id in comp.expired_mandatory_ids:
            blockers.append(
                ReadinessFinding(
                    record_type="compliance_requirement",
                    record_id=req_id,
                    asset_id=asset.id,
                    asset_code=asset.asset_code,
                    asset_name=asset.name,
                    asset_criticality=criticality,
                    severity="blocker",
                    title="Expired mandatory compliance certificate",
                    detail="Mandatory compliance evidence has expired",
                    recommended_action="Renew compliance document",
                    destination_route="/compliance",
                )
            )
        for req_id in comp.unverified_or_rejected_mandatory_ids:
            blockers.append(
                ReadinessFinding(
                    record_type="compliance_requirement",
                    record_id=req_id,
                    asset_id=asset.id,
                    asset_code=asset.asset_code,
                    asset_name=asset.name,
                    asset_criticality=criticality,
                    severity="blocker",
                    title="Unverified or rejected mandatory evidence",
                    detail="Mandatory document requires authorized verification",
                    recommended_action="Review and verify compliance document",
                    destination_route="/compliance",
                )
            )
        for req_id in comp.expiring_soon_ids:
            warnings.append(
                ReadinessFinding(
                    record_type="compliance_requirement",
                    record_id=req_id,
                    asset_id=asset.id,
                    asset_code=asset.asset_code,
                    asset_name=asset.name,
                    asset_criticality=criticality,
                    severity="warning",
                    title="Compliance certificate expiring soon",
                    detail="Certificate is within configured expiry warning window",
                    recommended_action="Prepare renewal document",
                    destination_route="/compliance",
                )
            )
        if comp.valid_verified_ids:
            evidence.append(
                f"{len(comp.valid_verified_ids)} verified compliance requirement(s) valid."
            )

        completed_inspections = passed_insps_by_asset.get(asset.id, [])
        if completed_inspections:
            evidence.append(
                f"{len(completed_inspections)} passed inspection(s) recorded."
            )

        has_assessment_data = bool(
            lifecycle != AssetStatus.draft
            and (
                schedules
                or comp.valid_verified_ids
                or comp.expiring_soon_ids
                or completed_inspections
            )
        )
        if blockers:
            state = ReadinessState.not_ready
            explanation = f"{len(blockers)} blocker(s) prevent operational readiness."
        elif warnings:
            state = ReadinessState.attention_required
            explanation = f"{len(warnings)} warning(s) require attention."
        elif not has_assessment_data:
            state = ReadinessState.insufficient_evidence
            explanation = "No preventive schedules, inspections, or compliance requirements recorded yet."
        else:
            state = ReadinessState.ready
            explanation = "All evaluated maintenance, inspection, and compliance checks pass."

        results.append(
            AssetReadinessPublic(
                asset_id=asset.id,
                asset_code=asset.asset_code,
                asset_name=asset.name,
                lifecycle_status=lifecycle,
                criticality=criticality,
                state=state,
                evaluated_at=current,
                policy_version=READINESS_POLICY_VERSION,
                blockers=blockers,
                warnings=warnings,
                supporting_evidence=evidence,
                explanation=explanation,
            )
        )
    return results


