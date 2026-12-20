"""Idempotent synthetic demo data for Phase 6 Lifecycle Cost Intelligence."""

import uuid
from decimal import Decimal

from sqlmodel import Session, select

from app.models import (
    Asset,
    AssetExpense,
    CostScenario,
    CostScenarioCompareRequest,
    Organization,
)
from app.services.costs import compare_repair_vs_replace


def seed_demo_costs(session: Session, actor_user_id: uuid.UUID) -> None:
    """Seed idempotent synthetic AssetExpense and CostScenario records."""
    orgs = session.exec(select(Organization)).all()
    for org in orgs:
        assets = session.exec(
            select(Asset)
            .where(Asset.organization_id == org.id)
            .order_by(Asset.asset_code)
        ).all()
        if not assets:
            continue

        # 1. Seed a synthetic AssetExpense on the first asset if none exists
        first_asset = assets[0]
        existing_exp = session.exec(
            select(AssetExpense).where(
                AssetExpense.organization_id == org.id,
                AssetExpense.asset_id == first_asset.id,
            )
        ).first()
        if not existing_exp:
            session.add(
                AssetExpense(
                    organization_id=org.id,
                    asset_id=first_asset.id,
                    expense_type="calibration_service",
                    description="SYNTHETIC DEMO — External metrology calibration fee",
                    amount=Decimal("420.00"),
                    currency=(first_asset.currency or "USD").upper(),
                    created_by_user_id=actor_user_id,
                )
            )

        # 2. Seed 3 saved scenarios: retain-favorable, replace-favorable, equal-cost
        scenario_specs = [
            (
                first_asset,
                "Retain & Overhaul (5-Yr)",
                CostScenarioCompareRequest(
                    asset_id=first_asset.id,
                    name="Retain & Overhaul (5-Yr)",
                    analysis_period_years=5,
                    immediate_repair_estimate=Decimal("2500.00"),
                    existing_annual_maintenance=Decimal("1200.00"),
                    replacement_quotation=Decimal("18000.00"),
                    replacement_annual_maintenance=Decimal("800.00"),
                    installation_cost=Decimal("1500.00"),
                    disposal_proceeds=Decimal("500.00"),
                    notes="SYNTHETIC DEMO — Retaining existing unit is lower projected cost.",
                ),
            ),
        ]
        if len(assets) > 1:
            second_asset = assets[1]
            scenario_specs.append(
                (
                    second_asset,
                    "Replace Aging Unit (5-Yr)",
                    CostScenarioCompareRequest(
                        asset_id=second_asset.id,
                        name="Replace Aging Unit (5-Yr)",
                        analysis_period_years=5,
                        immediate_repair_estimate=Decimal("9500.00"),
                        existing_annual_maintenance=Decimal("4200.00"),
                        replacement_quotation=Decimal("16000.00"),
                        replacement_annual_maintenance=Decimal("900.00"),
                        installation_cost=Decimal("1200.00"),
                        disposal_proceeds=Decimal("1000.00"),
                        notes="SYNTHETIC DEMO — High recurring maintenance favors replacement.",
                    ),
                )
            )
        if len(assets) > 2:
            third_asset = assets[2]
            scenario_specs.append(
                (
                    third_asset,
                    "Break-Even Baseline (3-Yr)",
                    CostScenarioCompareRequest(
                        asset_id=third_asset.id,
                        name="Break-Even Baseline (3-Yr)",
                        analysis_period_years=3,
                        immediate_repair_estimate=Decimal("4000.00"),
                        existing_annual_maintenance=Decimal("2000.00"),
                        replacement_quotation=Decimal("7000.00"),
                        replacement_annual_maintenance=Decimal("1000.00"),
                        installation_cost=Decimal("0.00"),
                        disposal_proceeds=Decimal("0.00"),
                        notes="SYNTHETIC DEMO — Equal projected expenditure.",
                    ),
                )
            )

        for target_asset, scen_name, req in scenario_specs:
            existing_scen = session.exec(
                select(CostScenario).where(
                    CostScenario.organization_id == org.id,
                    CostScenario.asset_id == target_asset.id,
                    CostScenario.name == scen_name,
                )
            ).first()
            if existing_scen:
                continue
            comp = compare_repair_vs_replace(session, org.id, target_asset, req)
            session.add(
                CostScenario(
                    organization_id=org.id,
                    asset_id=target_asset.id,
                    name=scen_name,
                    currency=comp.currency,
                    analysis_period_years=req.analysis_period_years,
                    immediate_repair_estimate=req.immediate_repair_estimate,
                    existing_annual_maintenance=req.existing_annual_maintenance,
                    replacement_quotation=req.replacement_quotation,
                    replacement_annual_maintenance=req.replacement_annual_maintenance,
                    installation_cost=req.installation_cost,
                    disposal_proceeds=req.disposal_proceeds,
                    existing_downtime_cost=req.existing_downtime_cost,
                    replacement_downtime_cost=req.replacement_downtime_cost,
                    retain_total_projected=comp.retain_total_projected,
                    replace_total_projected=comp.replace_total_projected,
                    projected_difference=comp.projected_difference,
                    favorable_option=comp.favorable_option,
                    policy_version=comp.policy_version,
                    notes=req.notes,
                    created_by_user_id=actor_user_id,
                )
            )
    session.commit()
