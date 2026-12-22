import uuid
from datetime import UTC, datetime
from typing import Any

from fastapi import APIRouter, HTTPException, status
from sqlmodel import select

from app.api.deps import SessionDep, VerifiedOrgContext
from app.models import (
    ActionCentrePublic,
    Asset,
    AssetCriticality,
    AssetReadinessPublic,
    OrganizationReadinessPublic,
    OrganizationRole,
    ReadinessFinding,
    ReadinessState,
    ReadinessSummaryPublic,
)
from app.services.orbitsim import Scenario, Simulation, simulate
from app.services.readiness import (
    READINESS_POLICY_VERSION,
    evaluate_asset_readiness,
    evaluate_organization_readiness,
)

router = APIRouter(prefix="/organizations/{org_id}", tags=["readiness"])

_CRIT_RANK = {
    AssetCriticality.critical: 0,
    AssetCriticality.high: 1,
    AssetCriticality.medium: 2,
    AssetCriticality.low: 3,
}


def _scoped_assets(session: SessionDep, ctx: VerifiedOrgContext) -> list[Asset]:
    query = select(Asset).where(Asset.organization_id == ctx.organization.id)
    if (
        ctx.role == OrganizationRole.department_manager
        and ctx.membership.department_id is not None
    ):
        query = query.where(
            Asset.department_id == ctx.membership.department_id
        )
    return list(session.exec(query.order_by(Asset.asset_code)).all())


@router.get("/readiness", response_model=OrganizationReadinessPublic)
def get_organization_readiness(
    session: SessionDep,
    ctx: VerifiedOrgContext,
) -> Any:
    """Evaluate deterministic readiness across all permitted organization assets."""
    now = datetime.now(UTC)
    assets = _scoped_assets(session, ctx)
    results = evaluate_organization_readiness(
        session, ctx.organization.id, assets, now=now
    )
    counts: dict[ReadinessState, int] = dict.fromkeys(ReadinessState, 0)
    for r in results:
        counts[r.state] += 1

    return OrganizationReadinessPublic(
        evaluated_at=now,
        policy_version=READINESS_POLICY_VERSION,
        summary=ReadinessSummaryPublic(
            ready=counts[ReadinessState.ready],
            attention_required=counts[ReadinessState.attention_required],
            not_ready=counts[ReadinessState.not_ready],
            insufficient_evidence=counts[ReadinessState.insufficient_evidence],
            not_applicable=counts[ReadinessState.not_applicable],
        ),
        assets=results,
    )


@router.get(
    "/assets/{asset_id}/readiness", response_model=AssetReadinessPublic
)
def get_asset_readiness(
    asset_id: uuid.UUID,
    session: SessionDep,
    ctx: VerifiedOrgContext,
) -> Any:
    """Evaluate deterministic readiness for a single permitted asset."""
    asset = _asset(session, ctx, asset_id)
    return evaluate_asset_readiness(session, ctx.organization.id, asset)


def _asset(session: SessionDep, ctx: VerifiedOrgContext, asset_id: uuid.UUID) -> Asset:
    query = select(Asset).where(
        Asset.id == asset_id,
        Asset.organization_id == ctx.organization.id,
    )
    if (
        ctx.role == OrganizationRole.department_manager
        and ctx.membership.department_id is not None
    ):
        query = query.where(Asset.department_id == ctx.membership.department_id)
    asset = session.exec(query).first()
    if not asset:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND, detail="Asset not found"
        )
    return asset


@router.post("/assets/{asset_id}/simulate")
def simulate_readiness(
    asset_id: uuid.UUID,
    scenario: Scenario,
    session: SessionDep,
    ctx: VerifiedOrgContext,
) -> Simulation:
    """Compare hypothetical interventions against the current Passport assessment."""
    if (
        ctx.role == OrganizationRole.department_manager
        and ctx.membership.department_id is None
    ):
        raise HTTPException(404, "Asset not found")
    return simulate(session, _asset(session, ctx, asset_id), scenario)


@router.get("/actions", response_model=ActionCentrePublic)
def get_action_centre(
    session: SessionDep,
    ctx: VerifiedOrgContext,
) -> Any:
    """Return deduplicated, prioritized operational actions from live readiness."""
    now = datetime.now(UTC)
    assets = _scoped_assets(session, ctx)
    seen: set[tuple[str, uuid.UUID]] = set()
    items: list[ReadinessFinding] = []

    for asset in assets:
        res = evaluate_asset_readiness(
            session, ctx.organization.id, asset, now=now
        )
        for finding in [*res.blockers, *res.warnings]:
            key = (finding.record_type, finding.record_id)
            if key not in seen:
                seen.add(key)
                items.append(finding)

    items.sort(
        key=lambda f: (
            0 if f.severity == "blocker" else 1,
            _CRIT_RANK.get(f.asset_criticality, 9),
            f.due_date.timestamp() if f.due_date else float("inf"),
        )
    )

    return ActionCentrePublic(
        evaluated_at=now,
        policy_version=READINESS_POLICY_VERSION,
        blocker_count=sum(1 for i in items if i.severity == "blocker"),
        warning_count=sum(1 for i in items if i.severity == "warning"),
        items=items,
    )
