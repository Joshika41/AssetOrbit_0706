"""Deterministic compliance evaluation & Phase 5 Readiness integration contract."""

import uuid
from dataclasses import dataclass
from datetime import UTC, datetime, timedelta

from sqlmodel import Session, col, select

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
    return evaluate_document_state(latest_doc, warning_days=req.warning_days, now=now)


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
    *,
    now: datetime | None = None,
) -> AssetComplianceFacts:
    reqs, docs = load_compliance(session, organization_id, asset)
    return compliance_facts(asset.id, reqs, docs, now or datetime.now(UTC))


def load_compliance(
    session: Session, organization_id: uuid.UUID, asset: Asset
) -> tuple[list[ComplianceRequirement], dict[uuid.UUID, AssetDocument]]:
    return _load_compliance_batch(session, organization_id, [asset])[asset.id]


def _load_compliance_batch(
    session: Session, organization_id: uuid.UUID, assets: list[Asset]
) -> dict[
    uuid.UUID, tuple[list[ComplianceRequirement], dict[uuid.UUID, AssetDocument]]
]:
    """Index requirements once. Asset-specific scope takes precedence over category."""
    if not assets:
        return {}
    ids = {a.id for a in assets}
    reqs = session.exec(
        select(ComplianceRequirement)
        .where(
            ComplianceRequirement.organization_id == organization_id,
            col(ComplianceRequirement.is_applicable).is_(True),
        )
        .order_by(col(ComplianceRequirement.id))
    ).all()
    shared: list[ComplianceRequirement] = []
    categories: dict[uuid.UUID, list[ComplianceRequirement]] = {}
    specific: dict[uuid.UUID, list[ComplianceRequirement]] = {}
    for req in reqs:
        if req.asset_id is not None:
            specific.setdefault(req.asset_id, []).append(req)
        elif req.category_id is not None:
            categories.setdefault(req.category_id, []).append(req)
        else:
            shared.append(req)

    docs = session.exec(
        select(AssetDocument)
        .where(
            AssetDocument.organization_id == organization_id,
            col(AssetDocument.asset_id).in_(ids),
            col(AssetDocument.is_archived).is_(False),
        )
        .order_by(col(AssetDocument.updated_at).desc(), col(AssetDocument.id))
    ).all()
    latest: dict[uuid.UUID, dict[uuid.UUID, AssetDocument]] = {}
    for doc in docs:
        if doc.requirement_id:
            latest.setdefault(doc.asset_id, {}).setdefault(doc.requirement_id, doc)
    result = {}
    for asset in assets:
        category = categories.get(asset.category_id, []) if asset.category_id else []
        result[asset.id] = (
            shared + category + specific.get(asset.id, []),
            latest.get(asset.id, {}),
        )
    return result


def compliance_facts(
    asset_id: uuid.UUID,
    applicable_reqs: list[ComplianceRequirement],
    doc_by_req: dict[uuid.UUID, AssetDocument],
    now: datetime,
) -> AssetComplianceFacts:
    missing_mandatory: list[uuid.UUID] = []
    expired_mandatory: list[uuid.UUID] = []
    unverified_mandatory: list[uuid.UUID] = []
    expiring_soon: list[uuid.UUID] = []
    valid_verified: list[uuid.UUID] = []

    for req in applicable_reqs:
        state = evaluate_requirement_state(req, doc_by_req.get(req.id), now=now)
        if state == ComplianceState.missing and req.is_mandatory:
            missing_mandatory.append(req.id)
        elif state == ComplianceState.expired and req.is_mandatory:
            expired_mandatory.append(req.id)
        elif (
            state
            in {
                ComplianceState.pending_verification,
                ComplianceState.rejected,
            }
            and req.is_mandatory
        ):
            unverified_mandatory.append(req.id)
        elif state == ComplianceState.expiring_soon:
            expiring_soon.append(req.id)
        elif state == ComplianceState.valid:
            valid_verified.append(req.id)

    return AssetComplianceFacts(
        asset_id=asset_id,
        missing_mandatory_ids=missing_mandatory,
        expired_mandatory_ids=expired_mandatory,
        unverified_or_rejected_mandatory_ids=unverified_mandatory,
        expiring_soon_ids=expiring_soon,
        valid_verified_ids=valid_verified,
    )


def get_organization_compliance_facts(
    session: Session,
    organization_id: uuid.UUID,
    assets: list[Asset],
    *,
    now: datetime | None = None,
) -> dict[uuid.UUID, AssetComplianceFacts]:
    current = now or datetime.now(UTC)
    return {
        asset_id: compliance_facts(asset_id, reqs, docs, current)
        for asset_id, (reqs, docs) in _load_compliance_batch(
            session, organization_id, assets
        ).items()
    }
