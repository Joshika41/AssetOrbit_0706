"""Explicit opt-in endpoint benchmark for the disposable PostgreSQL runner."""

from collections.abc import Callable
from datetime import UTC, datetime, timedelta
from decimal import Decimal
from statistics import median
from time import perf_counter
from typing import Any, TypedDict
from uuid import UUID, uuid4

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import event
from sqlmodel import Session

from app.core.config import settings
from app.models import (
    Asset,
    AssetDependency,
    AssetDocument,
    AssetExpense,
    ComplianceRequirement,
    MaintenanceRecord,
    Organization,
    OrganizationMember,
    PreventiveSchedule,
    WorkOrder,
)
from tests.api.routes.test_organizations_isolation import _create_user_and_headers


class AssetScope(TypedDict):
    organization_id: UUID
    asset_id: UUID


@pytest.mark.parametrize("size", [100, 1000, 5000])
def test_industrial_endpoints(size: int, client: TestClient, db: Session) -> None:
    user, headers = _create_user_and_headers(client, db, f"{uuid4()}@example.com")
    org = Organization(
        name=f"Industrial fixture {size}", slug=str(uuid4()), created_by_user_id=user.id
    )
    db.add(org)
    db.flush()
    db.add(OrganizationMember(organization_id=org.id, user_id=user.id, role="admin"))
    assets = [
        Asset(
            organization_id=org.id,
            created_by_user_id=user.id,
            asset_code=f"B-{i:05d}",
            name=f"Bench equipment {i}",
            purchase_cost=8500,
            currency="USD",
            criticality="critical" if i % 10 == 0 else "medium",
            status="active",
        )
        for i in range(size)
    ]
    db.add_all(assets)
    db.flush()
    asset_ids = [asset.id for asset in assets]
    requirement = ComplianceRequirement(
        organization_id=org.id,
        created_by_user_id=user.id,
        title="Electrical certification",
        is_mandatory=True,
    )
    db.add(requirement)
    db.flush()
    now = datetime.now(UTC)
    for i, asset_id in enumerate(asset_ids):
        scope: AssetScope = {"organization_id": org.id, "asset_id": asset_id}
        db.add(
            PreventiveSchedule(
                **scope,
                created_by_user_id=user.id,
                title="Quarterly PM",
                next_due_date=now + timedelta(days=30 if i % 4 else -3),
            )
        )
        if i % 2 == 0:
            db.add(
                MaintenanceRecord(
                    **scope,
                    title="Prior PM",
                    status="completed",
                    due_date=now - timedelta(days=30),
                    completed_at=now - timedelta(days=31),
                    performed_by_user_id=user.id,
                    expense_amount=85,
                    currency="USD",
                )
            )
        if i % 5 == 0:
            db.add(
                WorkOrder(
                    **scope,
                    created_by_user_id=user.id,
                    wo_number=f"WO-{i:05d}",
                    title="Review recorded fault",
                    description="Synthetic benchmark",
                    priority="high",
                )
            )
        if i % 4:
            db.add(
                AssetDocument(
                    **scope,
                    created_by_user_id=user.id,
                    requirement_id=requirement.id,
                    title="Certificate",
                    verification_status="verified",
                    expiry_date=now + timedelta(days=90),
                )
            )
        if i % 10 == 0:
            db.add(
                AssetExpense(
                    **scope,
                    created_by_user_id=user.id,
                    description="Recorded synthetic cost",
                    amount=Decimal("125.00"),
                    currency="USD",
                )
            )
        # Independent 50-equipment cells, with direct and indirect exposures.
        if (i + 1) % 50:
            db.add(
                AssetDependency(
                    organization_id=org.id,
                    source_id=asset_id,
                    target_id=asset_ids[i + 1],
                    kind="Power",
                    description="Synthetic feeder",
                )
            )
    org_id = org.id
    db.commit()
    prefix = f"{settings.API_V1_STR}/organizations/{org_id}"
    focus = asset_ids[0]
    statements = 0

    def count_sql(*_args: Any) -> None:
        nonlocal statements
        statements += 1

    def get(route: str) -> None:
        response = client.get(prefix + route, headers=headers)
        assert response.status_code == 200, route

    def dashboard() -> None:
        for route in (
            "/assets?limit=1",
            "/readiness",
            "/actions",
            "/preventive-schedules",
            "/sites",
        ):
            get(route)

    def simulation() -> None:
        response = client.post(
            f"{prefix}/assets/{focus}/simulate", headers=headers, json={"selected": []}
        )
        assert response.status_code == 200

    endpoints: dict[str, Callable[[], None]] = {
        "dashboard_serial": dashboard,
        "registry_50": lambda: get("/assets?limit=50"),
        "readiness": lambda: get("/readiness"),
        "actions": lambda: get("/actions"),
        "graph": lambda: get(f"/dependencies?asset_id={focus}"),
        "simulation": simulation,
        "cost_summary": lambda: get("/costs/summary"),
        "readiness_report": lambda: get("/reports/operational_readiness"),
        "inventory_pdf": lambda: get("/reports/asset_inventory/export?format=pdf"),
    }
    engine = db.get_bind()
    event.listen(engine, "before_cursor_execute", count_sql)
    try:
        for name, run in endpoints.items():
            run()
            timings = []
            queries = []
            for _ in range(3):
                statements = 0
                started = perf_counter()
                run()
                timings.append((perf_counter() - started) * 1000)
                queries.append(statements)
            print(  # noqa: T201
                f"BENCH {size} {name} {median(timings):.1f} {max(timings):.1f} {min(queries)} {max(queries)}"
            )
    finally:
        event.remove(engine, "before_cursor_execute", count_sql)
