"""Read-only counterfactual evaluation using the Passport policy."""

from datetime import UTC, datetime, timedelta
from hashlib import sha256
from typing import Literal
from uuid import UUID

from fastapi import HTTPException
from pydantic import BaseModel, ConfigDict, Field
from sqlmodel import Session

from app.models import (
    Asset,
    AssetDocument,
    AssetReadinessPublic,
    AssetStatus,
    ComplianceRequirement,
    DocumentVerificationStatus,
    PreventiveIntervalUnit,
    PreventiveSchedule,
    ReadinessFinding,
    WorkOrder,
    WorkOrderStatus,
)
from app.services.compliance import compliance_facts, load_compliance
from app.services.lifecycle import (
    compute_next_due_date,
    operational_hold,
    validate_work_order_transition,
)
from app.services.readiness import ReadinessRecords, assess, load_readiness


class Scenario(BaseModel):
    model_config = ConfigDict(extra="forbid")
    selected: list[str] = Field(max_length=500)
    revision: str | None = Field(default=None, max_length=64)


class Intervention(BaseModel):
    key: str
    record_id: UUID
    kind: Literal["work_order", "maintenance", "compliance"]
    title: str
    severity: Literal["blocker", "warning", "info"]
    evidence: str
    assumption: str


class Simulation(BaseModel):
    before: AssetReadinessPublic
    after: AssetReadinessPublic
    revision: str
    options: list[Intervention]
    cleared: list[ReadinessFinding]
    introduced: list[ReadinessFinding]
    explanation: str


def needs_renewal(
    doc: AssetDocument, req: ComplianceRequirement, now: datetime
) -> bool:
    if doc.expiry_date is None:
        return False
    expiry = doc.expiry_date
    if expiry.tzinfo is None:
        expiry = expiry.replace(tzinfo=UTC)
    return expiry <= now + timedelta(days=req.warning_days)


def choices(
    asset: Asset,
    records: ReadinessRecords,
    requirements: list[ComplianceRequirement],
    documents: dict[UUID, AssetDocument],
    before: AssetReadinessPublic,
) -> list[Intervention]:
    if asset.status == AssetStatus.retired:
        return []
    now = before.evaluated_at
    findings = {f.record_id: f for f in before.blockers + before.warnings}
    blockers = {f.record_id for f in before.blockers}
    result: list[Intervention] = []
    for wo in records.orders:
        if wo.status == WorkOrderStatus.verified:
            continue
        linked = [i for i in records.failures if i.linked_work_order_id == wo.id]
        verify = wo.status == WorkOrderStatus.resolved
        result.append(
            Intervention(
                key=f"work:{wo.id}",
                record_id=wo.id,
                kind="work_order",
                title=f"{wo.wo_number} · {wo.title}",
                severity="blocker"
                if wo.id in blockers
                or linked
                or asset.status == AssetStatus.in_maintenance
                else "warning"
                if wo.id in findings
                else "info",
                evidence=f"{wo.priority.capitalize()} priority · {wo.status.replace('_', ' ')}"
                + (f" · {len(linked)} linked failed inspection(s)" if linked else ""),
                assumption="Assume authorized verification."
                if verify
                else "Assume corrective work is completed, resolved and verified.",
            )
        )
    for schedule in records.schedules:
        if schedule.id not in findings:
            continue
        next_due = compute_next_due_date(
            now, PreventiveIntervalUnit(schedule.interval_unit), schedule.interval_value
        )
        result.append(
            Intervention(
                key=f"maintenance:{schedule.id}",
                record_id=schedule.id,
                kind="maintenance",
                title=schedule.title,
                severity="blocker" if schedule.id in blockers else "warning",
                evidence=findings[schedule.id].detail,
                assumption=f"Assume completion today. Next due {next_due.date().isoformat()}.",
            )
        )
    for req in requirements:
        doc = documents.get(req.id)
        if not req.is_mandatory or not doc or req.id not in findings:
            continue
        renew = needs_renewal(doc, req, now)
        result.append(
            Intervention(
                key=f"document:{doc.id}",
                record_id=doc.id,
                kind="compliance",
                title=req.title,
                severity="blocker" if req.id in blockers else "warning",
                evidence=f"{doc.title} v{doc.current_version} · {doc.verification_status}"
                + (
                    f" · expires {doc.expiry_date.date().isoformat()}"
                    if doc.expiry_date
                    else ""
                ),
                assumption=f"Assume renewal and authorized verification beyond the {req.warning_days}-day warning window."
                if renew
                else "Assume an authorized reviewer verifies this document.",
            )
        )
    return sorted(result, key=lambda o: (o.kind, o.title, o.key))


def project(
    asset: Asset,
    records: ReadinessRecords,
    requirements: list[ComplianceRequirement],
    documents: dict[UUID, AssetDocument],
    selected: set[str],
    now: datetime,
) -> AssetReadinessPublic:
    # Fresh SQLModel objects have no session or shared SQLAlchemy instrumentation.
    copy = Asset.model_validate(asset)
    orders = [WorkOrder.model_validate(w) for w in records.orders]
    schedules = [PreventiveSchedule.model_validate(s) for s in records.schedules]
    docs = {k: AssetDocument.model_validate(d) for k, d in documents.items()}
    verified = False
    for wo in orders:
        if f"work:{wo.id}" not in selected:
            continue
        state = WorkOrderStatus(wo.status)
        if state == WorkOrderStatus.open:
            validate_work_order_transition(state, WorkOrderStatus.in_progress, None)
            state = WorkOrderStatus.in_progress
        validate_work_order_transition(state, WorkOrderStatus.resolved, None)
        validate_work_order_transition(
            WorkOrderStatus.resolved, WorkOrderStatus.verified, None
        )
        wo.status = WorkOrderStatus.verified.value
        verified = True
    if (
        verified
        and copy.status == AssetStatus.in_maintenance
        and not operational_hold(orders, records.failures)
    ):
        copy.status = AssetStatus.active.value
    for schedule in schedules:
        if f"maintenance:{schedule.id}" in selected:
            schedule.last_completed_at = now
            schedule.next_due_date = compute_next_due_date(
                now,
                PreventiveIntervalUnit(schedule.interval_unit),
                schedule.interval_value,
            )
    for req in requirements:
        doc = docs.get(req.id)
        if doc and f"document:{doc.id}" in selected:
            doc.verification_status = DocumentVerificationStatus.verified.value
            if needs_renewal(doc, req, now):
                # Assume validity beyond the warning window without inventing a date.
                doc.expiry_date = None
    facts = compliance_facts(asset.id, requirements, docs, now)
    return assess(
        copy,
        ReadinessRecords(facts, orders, records.failures, schedules, records.passed),
        now,
    )


def simulate(session: Session, asset: Asset, scenario: Scenario) -> Simulation:
    now = datetime.now(UTC)
    reqs, docs = load_compliance(session, asset.organization_id, asset)
    facts = compliance_facts(asset.id, reqs, docs, now)
    records = load_readiness(session, asset.organization_id, asset, now, facts)
    before = assess(asset, records, now)
    options = choices(asset, records, reqs, docs, before)
    # Bind selections to the scoped evidence and time-sensitive policy findings.
    versions = sorted(
        r.model_dump_json(
            include={
                "id",
                "updated_at",
                "current_version",
                "status",
                "verification_status",
                "next_due_date",
                "expiry_date",
                "interval_value",
                "interval_unit",
                "warning_days",
                "linked_work_order_id",
            }
        )
        for r in [
            asset,
            *records.orders,
            *records.schedules,
            *records.failures,
            *reqs,
            *docs.values(),
        ]
    )
    revision = sha256(
        str((versions, options, before.model_dump(exclude={"evaluated_at"}))).encode()
    ).hexdigest()
    selected = set(scenario.selected)
    if (
        len(selected) != len(scenario.selected)
        or not selected.issubset({o.key for o in options})
        or (selected and scenario.revision != revision)
    ):
        raise HTTPException(
            409,
            "Evidence changed or selection is unavailable. Reset and review the current records.",
        )
    after = project(asset, records, reqs, docs, selected, now) if selected else before
    actual = before.blockers + before.warnings
    projected = after.blockers + after.warnings
    cleared = [f for f in actual if f not in projected]
    introduced = [f for f in projected if f not in actual]
    if not selected:
        explanation = (
            "No assumptions selected. Both columns show the recorded asset assessment."
        )
    else:
        outcome = (
            "Readiness would stay the same."
            if before.state == after.state
            else "Readiness would change."
        )
        if after.blockers:
            reason = (
                "One blocker would remain."
                if len(after.blockers) == 1
                else f"{len(after.blockers)} blockers would remain."
            )
        elif after.warnings:
            reason = (
                "One warning would remain."
                if len(after.warnings) == 1
                else f"{len(after.warnings)} warnings would remain."
            )
        else:
            reason = after.explanation
        explanation = f"{outcome} {reason}"
    return Simulation(
        before=before,
        after=after,
        options=options,
        revision=revision,
        cleared=cleared,
        introduced=introduced,
        explanation=explanation,
    )
