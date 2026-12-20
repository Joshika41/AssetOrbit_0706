"""Deterministic compliance evaluation & Phase 5 Readiness integration contract."""

import uuid
from dataclasses import dataclass
from datetime import UTC, datetime, timedelta

from sqlmodel import Session, select

from app.models import (
    Asset,
    AssetDocument,
    ComplianceRequirement,
    ComplianceState,
    DocumentVerificationStatus,
)


def evaluate_document_state(
    doc: AssetDocument,
    warning_days: int = 30,
    now: datetime | None = None,
) -> ComplianceState:
    """Compute deterministic compliance state for a single document."""
    current = now or datetime.now(UTC)
    if doc.verification_status == DocumentVerificationStatus.rejected.value:
        return ComplianceState.rejected
    if doc.verification_status == DocumentVerificationStatus.pending.value:
        return ComplianceState.pending_verification

    if doc.expiry_date is not None:
        exp = (
            doc.expiry_date.replace(tzinfo=UTC)
            if doc.expiry_date.tzinfo is None
            else doc.expiry_date
        )
        if exp < current:
            return ComplianceState.expired
        if exp <= current + timedelta(days=warning_days):
            return ComplianceState.expiring_soon

    return ComplianceState.valid


def evaluate_requirement_state(
    req: ComplianceRequirement,
    latest_doc: AssetDocument | None,
    now: datetime | None = None,
) -> ComplianceState:
    """Evaluate a compliance requirement against its latest supporting document."""
    if not req.is_applicable:
        return ComplianceState.not_applicable
    if latest_doc is None:
        return ComplianceState.missing
    return evaluate_document_state(
        latest_doc, warning_days=req.warning_days, now=now
    )


@dataclass(frozen=True)
class AssetComplianceFacts:
    """Structured compliance facts consumed by the Phase 5 Readiness Engine."""

    asset_id: uuid.UUID
    missing_mandatory_ids: list[uuid.UUID]
    expired_mandatory_ids: list[uuid.UUID]
    unverified_or_rejected_mandatory_ids: list[uuid.UUID]
    expiring_soon_ids: list[uuid.UUID]
    valid_verified_ids: list[uuid.UUID]


def get_asset_compliance_facts(
    session: Session,
    organization_id: uuid.UUID,
    asset: Asset,
) -> AssetComplianceFacts:
    """Evaluate all applicable requirements for an asset (Phase 5 Readiness contract)."""
    reqs = session.exec(
        select(ComplianceRequirement).where(
            ComplianceRequirement.organization_id == organization_id,
        )
    ).all()
    applicable_reqs = [
        r
        for r in reqs
        if r.asset_id == asset.id
        or (r.asset_id is None and r.category_id == asset.category_id)
        or (r.asset_id is None and r.category_id is None)
    ]

    docs = session.exec(
        select(AssetDocument)
        .where(
            AssetDocument.organization_id == organization_id,
            AssetDocument.asset_id == asset.id,
            AssetDocument.is_archived.is_(False),  # type: ignore[attr-defined]
        )
        .order_by(AssetDocument.updated_at.desc())  # type: ignore[attr-defined]
    ).all()

    doc_by_req: dict[uuid.UUID, AssetDocument] = {}
    for d in docs:
        if d.requirement_id and d.requirement_id not in doc_by_req:
            doc_by_req[d.requirement_id] = d

    missing_mandatory: list[uuid.UUID] = []
    expired_mandatory: list[uuid.UUID] = []
    unverified_mandatory: list[uuid.UUID] = []
    expiring_soon: list[uuid.UUID] = []
    valid_verified: list[uuid.UUID] = []

    now = datetime.now(UTC)
    for req in applicable_reqs:
        state = evaluate_requirement_state(req, doc_by_req.get(req.id), now=now)
        if state == ComplianceState.missing and req.is_mandatory:
            missing_mandatory.append(req.id)
        elif state == ComplianceState.expired and req.is_mandatory:
            expired_mandatory.append(req.id)
        elif state in {
            ComplianceState.pending_verification,
            ComplianceState.rejected,
        } and req.is_mandatory:
            unverified_mandatory.append(req.id)
        elif state == ComplianceState.expiring_soon:
            expiring_soon.append(req.id)
        elif state == ComplianceState.valid:
            valid_verified.append(req.id)

    return AssetComplianceFacts(
        asset_id=asset.id,
        missing_mandatory_ids=missing_mandatory,
        expired_mandatory_ids=expired_mandatory,
        unverified_or_rejected_mandatory_ids=unverified_mandatory,
        expiring_soon_ids=expiring_soon,
        valid_verified_ids=valid_verified,
    )
