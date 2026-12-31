"""Deterministic Lifecycle Cost Intelligence & Repair-vs-Replace Scenario Engine (Phase 6)."""

import uuid
from collections import defaultdict
from collections.abc import Sequence
from datetime import UTC, datetime
from decimal import Decimal

from fastapi import HTTPException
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
ASSET_CURRENCIES = frozenset(
    {"AUD", "CAD", "CHF", "CNY", "EUR", "GBP", "INR", "JPY", "SGD", "USD"}
)


def validate_asset_currency(currency: str) -> str:
    code = currency.strip().upper()
    if code not in ASSET_CURRENCIES:
        raise HTTPException(
            422,
            "Choose a supported asset currency: " + ", ".join(sorted(ASSET_CURRENCIES)),
        )
    return code


def require_asset_currency(asset: Asset, currency: str | None) -> str:
    code = asset.currency.upper()
    if currency is not None and currency.strip().upper() != code:
        raise HTTPException(
            422,
            f"Use {code}, the asset's recorded currency. Amounts are not converted.",
        )
    return code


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
    maint_records = session.exec(
        select(MaintenanceRecord).where(
            MaintenanceRecord.organization_id == organization_id,
            MaintenanceRecord.asset_id == asset.id,
        )
    ).all()
    work_orders = session.exec(
        select(WorkOrder).where(
            WorkOrder.organization_id == organization_id,
            WorkOrder.asset_id == asset.id,
        )
    ).all()
    other_expenses = session.exec(
        select(AssetExpense).where(
            AssetExpense.organization_id == organization_id,
            AssetExpense.asset_id == asset.id,
        )
    ).all()
    return _asset_breakdown(asset, maint_records, work_orders, other_expenses)


def _asset_breakdown(
    asset: Asset,
    maintenance: Sequence[MaintenanceRecord],
    orders: Sequence[WorkOrder],
    expenses: Sequence[AssetExpense],
) -> AssetCostBreakdownPublic:
    currency = asset.currency.upper()
    acquisition = (
        _to_decimal(asset.purchase_cost) if asset.purchase_cost is not None else None
    )
    amounts: list[list[tuple[str, Decimal | float]]] = [
        [
            (r.currency.upper(), r.expense_amount)
            for r in maintenance
            if r.expense_amount is not None
        ],
        [
            (w.currency.upper(), w.expense_amount)
            for w in orders
            if w.expense_amount is not None
        ],
        [(e.currency.upper(), e.amount) for e in expenses],
    ]
    preventive, corrective, other = [
        sum((_to_decimal(amount) for code, amount in group if code == currency), ZERO)
        for group in amounts
    ]
    has_recorded_expense = any(
        code == currency for group in amounts for code, _ in group
    )
    return AssetCostBreakdownPublic(
        asset_id=asset.id,
        asset_code=asset.asset_code,
        asset_name=asset.name,
        currency=currency,
        acquisition_cost=acquisition,
        preventive_maintenance_cost=preventive,
        corrective_repair_cost=corrective,
        other_expense_cost=other,
        total_recorded_ownership_cost=(
            (acquisition or ZERO) + preventive + corrective + other
            if acquisition is not None or has_recorded_expense
            else None
        ),
        repair_frequency=len(orders),
        has_missing_cost_data=acquisition is None,
        other_currencies=sorted(
            {code for group in amounts for code, _ in group if code != currency}
        ),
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
            select(AssetExpense).where(AssetExpense.organization_id == organization_id)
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

    breakdowns = [
        _asset_breakdown(a, mrs_by_asset[a.id], wos_by_asset[a.id], exps_by_asset[a.id])
        for a in assets
    ]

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
    # Monthly expenditure across MaintenanceRecord, WorkOrder, AssetExpense
    monthly_map: dict[tuple[str, str], dict[str, Decimal]] = defaultdict(
        lambda: {"preventive": ZERO, "corrective": ZERO, "other": ZERO}
    )

    for mr in all_mrs:
        if mr.asset_id in asset_ids and mr.expense_amount is not None:
            dt_mr = mr.completed_at or mr.created_at
            month_key = dt_mr.astimezone(UTC).strftime("%Y-%m")
            curr = mr.currency.upper()
            monthly_map[(month_key, curr)]["preventive"] += _to_decimal(
                mr.expense_amount
            )

    for wo in all_wos:
        if wo.asset_id in asset_ids and wo.expense_amount is not None:
            dt = wo.resolved_at or wo.created_at
            month_key = dt.astimezone(UTC).strftime("%Y-%m")
            curr = wo.currency.upper()
            monthly_map[(month_key, curr)]["corrective"] += _to_decimal(
                wo.expense_amount
            )

    for exp in all_exps:
        if exp.asset_id in asset_ids:
            month_key = exp.incurred_at.astimezone(UTC).strftime("%Y-%m")
            curr = exp.currency.upper()
            monthly_map[(month_key, curr)]["other"] += _to_decimal(exp.amount)

    for (_, currency), vals in monthly_map.items():
        for kind, value in vals.items():
            currency_map[currency][kind] += value

    currency_totals = [
        CurrencyTotalsPublic(
            currency=curr,
            acquisition_total=vals["acquisition"].quantize(Decimal("0.01")),
            preventive_total=vals["preventive"].quantize(Decimal("0.01")),
            corrective_total=vals["corrective"].quantize(Decimal("0.01")),
            other_total=vals["other"].quantize(Decimal("0.01")),
            total_recorded_ownership=(
                vals["acquisition"]
                + vals["preventive"]
                + vals["corrective"]
                + vals["other"]
            ).quantize(Decimal("0.01")),
        )
        for curr, vals in sorted(currency_map.items())
    ]

    monthly_expenditure = [
        MonthlyExpenditurePublic(
            month=month,
            currency=curr,
            preventive_cost=vals["preventive"].quantize(Decimal("0.01")),
            corrective_cost=vals["corrective"].quantize(Decimal("0.01")),
            other_cost=vals["other"].quantize(Decimal("0.01")),
            total_cost=(
                vals["preventive"] + vals["corrective"] + vals["other"]
            ).quantize(Decimal("0.01")),
        )
        for (month, curr), vals in sorted(monthly_map.items())
    ]

    by_currency: dict[str, list[AssetCostBreakdownPublic]] = defaultdict(list)
    for breakdown in breakdowns:
        by_currency[breakdown.currency].append(breakdown)
    highest_cost_assets = [
        cost
        for _, items in sorted(by_currency.items())
        for cost in sorted(
            items,
            key=lambda b: (
                -(
                    b.preventive_maintenance_cost
                    + b.corrective_repair_cost
                    + b.other_expense_cost
                ),
                b.asset_code,
            ),
        )[:10]
    ]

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
    currency = require_asset_currency(asset, req.currency)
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
    if breakdown.other_currencies:
        limitations.append(
            "Historical expenses in other currencies are excluded from this comparison."
        )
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
