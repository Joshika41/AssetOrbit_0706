"""Non-mutating unit tests for Phase 6 Lifecycle Cost Intelligence."""

import uuid
from datetime import UTC, datetime
from decimal import Decimal
from unittest.mock import MagicMock

from app.models import (
    Asset,
    AssetExpense,
    AssetStatus,
    CostScenarioCompareRequest,
    MaintenanceRecord,
    WorkOrder,
    WorkOrderPriority,
    WorkOrderStatus,
    get_datetime_utc,
)
from app.services.costs import (
    compare_repair_vs_replace,
    compute_asset_cost_breakdown,
    compute_organization_cost_summary,
)


def _make_asset(
    *,
    purchase_cost: float | None = 10000.00,
    currency: str = "USD",
) -> Asset:
    now = get_datetime_utc()
    return Asset(
        id=uuid.uuid4(),
        organization_id=uuid.uuid4(),
        asset_code="AST-COST-1",
        name="Precision Lathe",
        status=AssetStatus.active.value,
        purchase_cost=purchase_cost,
        currency=currency,
        created_by_user_id=uuid.uuid4(),
        created_at=now,
        updated_at=now,
    )


def test_exact_decimal_breakdown_and_no_double_counting() -> None:
    now = datetime.now(UTC)
    asset = _make_asset(purchase_cost=10000.10)
    mr = MaintenanceRecord(
        id=uuid.uuid4(),
        organization_id=asset.organization_id,
        asset_id=asset.id,
        performed_at=now,
        summary="Quarterly PM",
        expense_amount=250.25,
        created_by_user_id=uuid.uuid4(),
        created_at=now,
    )
    wo = WorkOrder(
        id=uuid.uuid4(),
        organization_id=asset.organization_id,
        asset_id=asset.id,
        wo_number="WO-1",
        title="Spindle repair",
        description="Bearing",
        priority=WorkOrderPriority.high.value,
        status=WorkOrderStatus.verified.value,
        expense_amount=1200.40,
        created_by_user_id=uuid.uuid4(),
        created_at=now,
        updated_at=now,
    )
    exp = AssetExpense(
        id=uuid.uuid4(),
        organization_id=asset.organization_id,
        asset_id=asset.id,
        expense_type="calibration",
        description="External cert",
        amount=Decimal("150.00"),
        currency="USD",
        created_by_user_id=uuid.uuid4(),
        created_at=now,
    )
    session = MagicMock()
    session.exec.return_value.all.side_effect = [[mr], [wo], [exp]]
    res = compute_asset_cost_breakdown(session, asset.organization_id, asset)
    assert res.acquisition_cost == Decimal("10000.10")
    assert res.preventive_maintenance_cost == Decimal("250.25")
    assert res.corrective_repair_cost == Decimal("1200.40")
    assert res.other_expense_cost == Decimal("150.00")
    assert res.total_recorded_ownership_cost == Decimal("11600.75")
    assert res.has_missing_cost_data is False


def test_missing_acquisition_cost_distinguished_from_zero() -> None:
    asset_missing = _make_asset(purchase_cost=None)
    session = MagicMock()
    session.exec.return_value.all.side_effect = [[], [], []]
    res_missing = compute_asset_cost_breakdown(
        session, asset_missing.organization_id, asset_missing
    )
    assert res_missing.acquisition_cost is None
    assert res_missing.has_missing_cost_data is True
    assert res_missing.total_recorded_ownership_cost is None

    asset_zero = _make_asset(purchase_cost=0.0)
    session.exec.return_value.all.side_effect = [[], [], []]
    res_zero = compute_asset_cost_breakdown(
        session, asset_zero.organization_id, asset_zero
    )
    assert res_zero.acquisition_cost == Decimal("0.00")
    assert res_zero.has_missing_cost_data is False
    assert res_zero.total_recorded_ownership_cost == Decimal("0.00")


def test_currency_separation_in_org_summary() -> None:
    org_id = uuid.uuid4()
    a_usd = _make_asset(purchase_cost=1000.0, currency="USD")
    a_eur = _make_asset(purchase_cost=2000.0, currency="EUR")
    session = MagicMock()
    session.exec.return_value.all.side_effect = [
        [a_usd, a_eur],  # assets
        [], [], [],      # a_usd mr, wo, exp
        [], [], [],      # a_eur mr, wo, exp
        [], [], [],      # monthly mr, wo, exp
    ]
    summary = compute_organization_cost_summary(session, org_id)
    currencies = {c.currency: c.acquisition_total for c in summary.currency_totals}
    assert currencies == {"EUR": Decimal("2000.00"), "USD": Decimal("1000.00")}


def test_repair_vs_replace_outcomes_and_sunk_cost_exclusion() -> None:
    asset = _make_asset(purchase_cost=50000.00)
    session = MagicMock()

    # 1. Retain favorable
    session.exec.return_value.all.side_effect = [[], [], []]
    req_retain = CostScenarioCompareRequest(
        asset_id=asset.id,
        analysis_period_years=5,
        immediate_repair_estimate=Decimal("2000.00"),
        existing_annual_maintenance=Decimal("1000.00"),
        replacement_quotation=Decimal("15000.00"),
        replacement_annual_maintenance=Decimal("800.00"),
    )
    res_retain = compare_repair_vs_replace(session, asset.organization_id, asset, req_retain)
    assert res_retain.favorable_option == "retain"
    assert res_retain.retain_total_projected == Decimal("7000.00")
    assert res_retain.replace_total_projected == Decimal("19000.00")

    # 2. Replace favorable
    session.exec.return_value.all.side_effect = [[], [], []]
    req_replace = CostScenarioCompareRequest(
        asset_id=asset.id,
        analysis_period_years=5,
        immediate_repair_estimate=Decimal("10000.00"),
        existing_annual_maintenance=Decimal("4000.00"),
        replacement_quotation=Decimal("15000.00"),
        replacement_annual_maintenance=Decimal("800.00"),
    )
    res_replace = compare_repair_vs_replace(session, asset.organization_id, asset, req_replace)
    assert res_replace.favorable_option == "replace"
    assert res_replace.retain_total_projected == Decimal("30000.00")
    assert res_replace.replace_total_projected == Decimal("19000.00")

    # 3. Equal cost
    session.exec.return_value.all.side_effect = [[], [], []]
    req_equal = CostScenarioCompareRequest(
        asset_id=asset.id,
        analysis_period_years=3,
        immediate_repair_estimate=Decimal("4000.00"),
        existing_annual_maintenance=Decimal("2000.00"),
        replacement_quotation=Decimal("7000.00"),
        replacement_annual_maintenance=Decimal("1000.00"),
    )
    res_equal = compare_repair_vs_replace(session, asset.organization_id, asset, req_equal)
    assert res_equal.favorable_option == "equal"
    assert res_equal.projected_difference == Decimal("0.00")
