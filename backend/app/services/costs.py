"""Deterministic Lifecycle Cost Intelligence & Repair-vs-Replace Scenario Engine (Phase 6)."""

import uuid
from collections import defaultdict
from datetime import UTC, datetime
from decimal import Decimal

from sqlmodel import Session, select

from app.models import (
    Asset,
    AssetCostBreakdownPublic,
    AssetExpense,
    CostScenarioCompareRequest,
    CostScenarioComparisonPublic,
    CurrencyTotalsPublic,
    MaintenanceRecord,
    MonthlyExpenditurePublic,
    OrganizationCostSummaryPublic,
    WorkOrder,
)

COST_SCENARIO_POLICY_VERSION = "cost-scenario-v1"
ZERO = Decimal("0.00")


def _to_decimal(value: Decimal | float | int | None) -> Decimal:
    if value is None:
        return ZERO
    return Decimal(str(value)).quantize(Decimal("0.01"))


def compute_asset_cost_breakdown(
    session: Session,
    organization_id: uuid.UUID,
    asset: Asset,
) -> AssetCostBreakdownPublic:
    """Compute exact Decimal cost breakdown for a single asset without double-counting."""
    currency = (asset.currency or "USD").upper()
    acquisition: Decimal | None = (
        _to_decimal(asset.purchase_cost) if asset.purchase_cost is not None else None
    )

    maint_records = session.exec(
        select(MaintenanceRecord).where(
            MaintenanceRecord.organization_id == organization_id,
            MaintenanceRecord.asset_id == asset.id,
        )
    ).all()
    preventive_total = sum(
        (_to_decimal(r.expense_amount) for r in maint_records),
        start=ZERO,
    )

    work_orders = session.exec(
        select(WorkOrder).where(
            WorkOrder.organization_id == organization_id,
            WorkOrder.asset_id == asset.id,
        )
    ).all()
    corrective_total = sum(
        (_to_decimal(wo.expense_amount) for wo in work_orders),
        start=ZERO,
    )

    other_expenses = session.exec(
        select(AssetExpense).where(
            AssetExpense.organization_id == organization_id,
            AssetExpense.asset_id == asset.id,
        )
    ).all()
    other_total = sum(
        (_to_decimal(e.amount) for e in other_expenses if e.currency.upper() == currency),
        start=ZERO,
    )

    has_missing = acquisition is None
    total_recorded: Decimal | None = (
        (acquisition + preventive_total + corrective_total + other_total).quantize(
            Decimal("0.01")
        )
        if acquisition is not None
        else (
            (preventive_total + corrective_total + other_total).quantize(Decimal("0.01"))
            if (preventive_total > ZERO or corrective_total > ZERO or other_total > ZERO)
            else None
        )
    )

    return AssetCostBreakdownPublic(
        asset_id=asset.id,
        asset_code=asset.asset_code,
        asset_name=asset.name,
        currency=currency,
        acquisition_cost=acquisition,
        preventive_maintenance_cost=preventive_total.quantize(Decimal("0.01")),
        corrective_repair_cost=corrective_total.quantize(Decimal("0.01")),
        other_expense_cost=other_total.quantize(Decimal("0.01")),
        total_recorded_ownership_cost=total_recorded,
        repair_frequency=len(work_orders),
        has_missing_cost_data=has_missing,
    )


def compute_organization_cost_summary(
    session: Session,
    organization_id: uuid.UUID,
    department_id: uuid.UUID | None = None,
) -> OrganizationCostSummaryPublic:
    """Aggregate organization-scoped lifecycle costs in O(1) SQL queries without cross-currency mixing."""
    stmt = select(Asset).where(Asset.organization_id == organization_id)
    if department_id is not None:
        stmt = stmt.where(Asset.department_id == department_id)
    assets = session.exec(stmt).all()
    asset_ids = {a.id for a in assets}

    all_mrs = (
        session.exec(
            select(MaintenanceRecord).where(
                MaintenanceRecord.organization_id == organization_id
            )
        ).all()
        if asset_ids
        else []
    )
    all_wos = (
        session.exec(
            select(WorkOrder).where(WorkOrder.organization_id == organization_id)
        ).all()
        if asset_ids
        else []
    )
    all_exps = (
        session.exec(
            select(AssetExpense).where(
                AssetExpense.organization_id == organization_id
            )
        ).all()
        if asset_ids
        else []
    )

    mrs_by_asset: dict[uuid.UUID, list[MaintenanceRecord]] = defaultdict(list)
    for mr in all_mrs:
        if mr.asset_id in asset_ids:
            mrs_by_asset[mr.asset_id].append(mr)

    wos_by_asset: dict[uuid.UUID, list[WorkOrder]] = defaultdict(list)
    for wo in all_wos:
        if wo.asset_id in asset_ids:
            wos_by_asset[wo.asset_id].append(wo)

    exps_by_asset: dict[uuid.UUID, list[AssetExpense]] = defaultdict(list)
    for exp in all_exps:
        if exp.asset_id in asset_ids:
            exps_by_asset[exp.asset_id].append(exp)

    breakdowns: list[AssetCostBreakdownPublic] = []
    for a in assets:
        currency = (a.currency or "USD").upper()
        acquisition: Decimal | None = (
            _to_decimal(a.purchase_cost) if a.purchase_cost is not None else None
        )
        preventive_total = sum(
            (_to_decimal(r.expense_amount) for r in mrs_by_asset[a.id]),
            start=ZERO,
        )
        a_wos = wos_by_asset[a.id]
        corrective_total = sum(
            (_to_decimal(wo.expense_amount) for wo in a_wos),
            start=ZERO,
        )
        other_total = sum(
            (_to_decimal(e.amount) for e in exps_by_asset[a.id] if e.currency.upper() == currency),
            start=ZERO,
        )
        has_missing = acquisition is None
        total_recorded: Decimal | None = (
            (acquisition + preventive_total + corrective_total + other_total).quantize(
                Decimal("0.01")
            )
            if acquisition is not None
            else (
                (preventive_total + corrective_total + other_total).quantize(
                    Decimal("0.01")
                )
                if (preventive_total > ZERO or corrective_total > ZERO or other_total > ZERO)
                else None
            )
        )
        breakdowns.append(
            AssetCostBreakdownPublic(
                asset_id=a.id,
                asset_code=a.asset_code,
                asset_name=a.name,
                currency=currency,
                acquisition_cost=acquisition,
                preventive_maintenance_cost=preventive_total.quantize(Decimal("0.01")),
                corrective_repair_cost=corrective_total.quantize(Decimal("0.01")),
                other_expense_cost=other_total.quantize(Decimal("0.01")),
                total_recorded_ownership_cost=total_recorded,
                repair_frequency=len(a_wos),
                has_missing_cost_data=has_missing,
            )
        )

    currency_map: dict[str, dict[str, Decimal]] = defaultdict(
        lambda: {
            "acquisition": ZERO,
            "preventive": ZERO,
            "corrective": ZERO,
            "other": ZERO,
        }
    )
    missing_count = 0
    for b in breakdowns:
        if b.has_missing_cost_data:
            missing_count += 1
        bucket = currency_map[b.currency]
        if b.acquisition_cost is not None:
            bucket["acquisition"] += b.acquisition_cost
        bucket["preventive"] += b.preventive_maintenance_cost
        bucket["corrective"] += b.corrective_repair_cost
        bucket["other"] += b.other_expense_cost

    currency_totals = [
        CurrencyTotalsPublic(
            currency=curr,
            acquisition_total=vals["acquisition"].quantize(Decimal("0.01")),
            preventive_total=vals["preventive"].quantize(Decimal("0.01")),
            corrective_total=vals["corrective"].quantize(Decimal("0.01")),
            other_total=vals["other"].quantize(Decimal("0.01")),
            total_recorded_ownership=(
                vals["acquisition"] + vals["preventive"] + vals["corrective"] + vals["other"]
            ).quantize(Decimal("0.01")),
        )
        for curr, vals in sorted(currency_map.items())
    ]

    # Monthly expenditure across MaintenanceRecord, WorkOrder, AssetExpense
    asset_currency = {a.id: (a.currency or "USD").upper() for a in assets}
    monthly_map: dict[tuple[str, str], dict[str, Decimal]] = defaultdict(
        lambda: {"preventive": ZERO, "corrective": ZERO, "other": ZERO}
    )

    for mr in all_mrs:
        if mr.asset_id in asset_ids and mr.expense_amount is not None:
            dt_mr = mr.completed_at or mr.created_at
            month_key = dt_mr.strftime("%Y-%m")
            curr = asset_currency[mr.asset_id]
            monthly_map[(month_key, curr)]["preventive"] += _to_decimal(mr.expense_amount)

    for wo in all_wos:
        if wo.asset_id in asset_ids and wo.expense_amount is not None:
            dt = wo.resolved_at or wo.created_at
            month_key = dt.strftime("%Y-%m")
            curr = asset_currency[wo.asset_id]
            monthly_map[(month_key, curr)]["corrective"] += _to_decimal(wo.expense_amount)

    for exp in all_exps:
        if exp.asset_id in asset_ids:
            month_key = exp.incurred_at.strftime("%Y-%m")
            curr = exp.currency.upper()
            monthly_map[(month_key, curr)]["other"] += _to_decimal(exp.amount)

    monthly_expenditure = [
        MonthlyExpenditurePublic(
            month=month,
            currency=curr,
            preventive_cost=vals["preventive"].quantize(Decimal("0.01")),
            corrective_cost=vals["corrective"].quantize(Decimal("0.01")),
            other_cost=vals["other"].quantize(Decimal("0.01")),
            total_cost=(vals["preventive"] + vals["corrective"] + vals["other"]).quantize(
                Decimal("0.01")
            ),
        )
        for (month, curr), vals in sorted(monthly_map.items())
    ]

    highest_cost_assets = sorted(
        breakdowns,
        key=lambda b: (
            b.preventive_maintenance_cost + b.corrective_repair_cost + b.other_expense_cost
        ),
        reverse=True,
    )[:10]

    return OrganizationCostSummaryPublic(
        currency_totals=currency_totals,
        monthly_expenditure=monthly_expenditure,
        highest_cost_assets=highest_cost_assets,
        assets_with_missing_costs=missing_count,
    )


def compare_repair_vs_replace(
    session: Session,
    organization_id: uuid.UUID,
    asset: Asset,
    req: CostScenarioCompareRequest,
) -> CostScenarioComparisonPublic:
    """Deterministic undiscounted Repair-vs-Replace comparison excluding sunk historical costs."""
    currency = (req.currency or asset.currency or "USD").upper()
    years = Decimal(req.analysis_period_years)

    retain_total = (
        req.immediate_repair_estimate
        + (req.existing_annual_maintenance * years)
        + req.existing_downtime_cost
    ).quantize(Decimal("0.01"))

    replace_total = (
        req.replacement_quotation
        + req.installation_cost
        - req.disposal_proceeds
        + (req.replacement_annual_maintenance * years)
        + req.replacement_downtime_cost
    ).quantize(Decimal("0.01"))

    difference = (retain_total - replace_total).quantize(Decimal("0.01"))
    if difference > ZERO:
        favorable = "replace"
        explanation = (
            f"Replacing is projected to cost {difference} {currency} less than retaining "
            f"over {req.analysis_period_years} year(s)."
        )
    elif difference < ZERO:
        favorable = "retain"
        explanation = (
            f"Retaining and repairing is projected to cost {abs(difference)} {currency} less "
            f"than replacing over {req.analysis_period_years} year(s)."
        )
    else:
        favorable = "equal"
        explanation = (
            f"Retaining and replacing have equal projected expenditure ({retain_total} {currency}) "
            f"over {req.analysis_period_years} year(s)."
        )

    breakdown = compute_asset_cost_breakdown(session, organization_id, asset)
    age_years: float | None = None
    if asset.acquisition_date is not None:
        acq_dt = (
            asset.acquisition_date.replace(tzinfo=UTC)
            if asset.acquisition_date.tzinfo is None
            else asset.acquisition_date
        )
        age_years = round((datetime.now(UTC) - acq_dt).days / 365.25, 2)

    assumptions = [
        f"Undiscounted {req.analysis_period_years}-year comparison ({COST_SCENARIO_POLICY_VERSION}).",
        "Historical purchase and past maintenance costs are treated as sunk costs and excluded from future projections.",
        "All future estimates are user-entered assumptions in " + currency + ".",
    ]
    limitations = [
        "Does not include time-value-of-money discounting, tax depreciation, or inflation.",
        "Decision support only; operational readiness and safety/compliance blockers remain independent.",
    ]
    if breakdown.has_missing_cost_data:
        limitations.append("Historical acquisition cost is unrecorded for this asset.")

    return CostScenarioComparisonPublic(
        asset_id=asset.id,
        asset_code=asset.asset_code,
        asset_name=asset.name,
        currency=currency,
        analysis_period_years=req.analysis_period_years,
        retain_total_projected=retain_total,
        replace_total_projected=replace_total,
        projected_difference=difference,
        favorable_option=favorable,
        policy_version=COST_SCENARIO_POLICY_VERSION,
        assumptions=assumptions,
        limitations=limitations,
        explanation=explanation,
        asset_age_years=age_years,
        historical_repair_count=breakdown.repair_frequency,
        historical_total_recorded=breakdown.total_recorded_ownership_cost,
    )
