"""Lifecycle Cost Intelligence & Repair-vs-Replace API routes (Phase 6)."""

import uuid
from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException
from sqlmodel import col, select

from app.api.deps import OrgContext, SessionDep, require_org_roles
from app.models import (
    Asset,
    AssetCostBreakdownPublic,
    AssetEventType,
    AssetExpense,
    AssetExpenseCreate,
    AssetExpensePublic,
    CostScenario,
    CostScenarioCompareRequest,
    CostScenarioComparisonPublic,
    CostScenarioPublic,
    OrganizationCostSummaryPublic,
    OrganizationRole,
)
from app.services.assets import record_asset_event
from app.services.costs import (
    compare_repair_vs_replace,
    compute_asset_cost_breakdown,
    compute_organization_cost_summary,
    require_asset_currency,
)
from app.services.lifecycle import get_active_asset_or_400

router = APIRouter(tags=["costs"])

_COST_READ_ROLES = (
    OrganizationRole.admin,
    OrganizationRole.asset_manager,
    OrganizationRole.department_manager,
    OrganizationRole.auditor,
)
_COST_WRITE_ROLES = (
    OrganizationRole.admin,
    OrganizationRole.asset_manager,
)


def _get_scoped_asset(
    session: SessionDep,
    org_ctx: OrgContext,
    asset_id: uuid.UUID,
) -> Asset:
    asset = session.get(Asset, asset_id)
    if not asset or asset.organization_id != org_ctx.organization.id:
        raise HTTPException(status_code=404, detail="Asset not found")
    if org_ctx.role == OrganizationRole.department_manager and (
        org_ctx.membership.department_id is None
        or asset.department_id != org_ctx.membership.department_id
    ):
        raise HTTPException(
            status_code=403, detail="Asset outside your department scope"
        )
    return asset


@router.get(
    "/organizations/{org_id}/costs/summary",
    response_model=OrganizationCostSummaryPublic,
)
def get_organization_cost_summary(
    session: SessionDep,
    org_ctx: Annotated[OrgContext, Depends(require_org_roles(*_COST_READ_ROLES))],
) -> OrganizationCostSummaryPublic:
    dept_id = (
        org_ctx.membership.department_id
        if org_ctx.role == OrganizationRole.department_manager
        else None
    )
    if org_ctx.role == OrganizationRole.department_manager and dept_id is None:
        raise HTTPException(404, "Department unavailable")
    return compute_organization_cost_summary(
        session, org_ctx.organization.id, department_id=dept_id
    )


@router.get(
    "/organizations/{org_id}/assets/{asset_id}/costs",
    response_model=AssetCostBreakdownPublic,
)
def get_asset_cost_breakdown(
    session: SessionDep,
    org_ctx: Annotated[OrgContext, Depends(require_org_roles(*_COST_READ_ROLES))],
    asset_id: uuid.UUID,
) -> AssetCostBreakdownPublic:
    asset = _get_scoped_asset(session, org_ctx, asset_id)
    return compute_asset_cost_breakdown(session, org_ctx.organization.id, asset)


@router.post(
    "/organizations/{org_id}/costs/expenses",
    response_model=AssetExpensePublic,
    status_code=201,
)
def create_asset_expense(
    session: SessionDep,
    org_ctx: Annotated[OrgContext, Depends(require_org_roles(*_COST_WRITE_ROLES))],
    payload: AssetExpenseCreate,
) -> AssetExpense:
    asset = get_active_asset_or_400(
        session, org_ctx.organization.id, payload.asset_id, lock=True
    )
    currency = require_asset_currency(asset, payload.currency)
    expense = AssetExpense(
        organization_id=org_ctx.organization.id,
        asset_id=asset.id,
        expense_type=payload.expense_type,
        description=payload.description,
        amount=payload.amount,
        currency=currency,
        created_by_user_id=org_ctx.user.id,
    )
    if payload.incurred_at is not None:
        expense.incurred_at = payload.incurred_at
    session.add(expense)
    record_asset_event(
        session=session,
        organization_id=org_ctx.organization.id,
        asset_id=asset.id,
        event_type=AssetEventType.updated,
        summary=f"Recorded {payload.expense_type} expense ({currency} {payload.amount})",
        actor_user_id=org_ctx.user.id,
    )
    session.commit()
    session.refresh(expense)
    return expense


@router.post(
    "/organizations/{org_id}/costs/scenarios/compare",
    response_model=CostScenarioComparisonPublic,
)
def compare_cost_scenario(
    session: SessionDep,
    org_ctx: Annotated[OrgContext, Depends(require_org_roles(*_COST_READ_ROLES))],
    payload: CostScenarioCompareRequest,
) -> CostScenarioComparisonPublic:
    asset = _get_scoped_asset(session, org_ctx, payload.asset_id)
    return compare_repair_vs_replace(session, org_ctx.organization.id, asset, payload)


@router.post(
    "/organizations/{org_id}/costs/scenarios",
    response_model=CostScenarioPublic,
    status_code=201,
)
def save_cost_scenario(
    session: SessionDep,
    org_ctx: Annotated[OrgContext, Depends(require_org_roles(*_COST_WRITE_ROLES))],
    payload: CostScenarioCompareRequest,
) -> CostScenario:
    asset = get_active_asset_or_400(
        session, org_ctx.organization.id, payload.asset_id, lock=True
    )
    comp = compare_repair_vs_replace(session, org_ctx.organization.id, asset, payload)
    scenario = CostScenario(
        organization_id=org_ctx.organization.id,
        asset_id=asset.id,
        name=payload.name,
        currency=comp.currency,
        analysis_period_years=payload.analysis_period_years,
        immediate_repair_estimate=payload.immediate_repair_estimate,
        existing_annual_maintenance=payload.existing_annual_maintenance,
        replacement_quotation=payload.replacement_quotation,
        replacement_annual_maintenance=payload.replacement_annual_maintenance,
        installation_cost=payload.installation_cost,
        disposal_proceeds=payload.disposal_proceeds,
        existing_downtime_cost=payload.existing_downtime_cost,
        replacement_downtime_cost=payload.replacement_downtime_cost,
        retain_total_projected=comp.retain_total_projected,
        replace_total_projected=comp.replace_total_projected,
        projected_difference=comp.projected_difference,
        favorable_option=comp.favorable_option,
        policy_version=comp.policy_version,
        notes=payload.notes,
        created_by_user_id=org_ctx.user.id,
    )
    session.add(scenario)
    record_asset_event(
        session=session,
        organization_id=org_ctx.organization.id,
        asset_id=asset.id,
        event_type=AssetEventType.updated,
        summary=f"Saved Repair-vs-Replace scenario '{payload.name}' ({comp.favorable_option})",
        actor_user_id=org_ctx.user.id,
    )
    session.commit()
    session.refresh(scenario)
    return scenario


@router.get(
    "/organizations/{org_id}/costs/scenarios",
    response_model=list[CostScenarioPublic],
)
def list_cost_scenarios(
    session: SessionDep,
    org_ctx: Annotated[OrgContext, Depends(require_org_roles(*_COST_READ_ROLES))],
    asset_id: uuid.UUID | None = None,
) -> list[CostScenario]:
    stmt = select(CostScenario).where(
        CostScenario.organization_id == org_ctx.organization.id
    )
    if asset_id is not None:
        _get_scoped_asset(session, org_ctx, asset_id)
        stmt = stmt.where(CostScenario.asset_id == asset_id)
    return list(session.exec(stmt.order_by(col(CostScenario.created_at).desc())).all())
