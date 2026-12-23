from datetime import UTC, datetime, timedelta
from typing import Any
from uuid import UUID

import pytest
from sqlalchemy import event
from sqlmodel import Session

from app.models import (
    Asset,
    AssetCriticality,
    AssetDependency,
    ComplianceRequirement,
    Inspection,
    PreventiveSchedule,
    WorkOrder,
    WorkOrderPriority,
)
from app.services.actions import prioritize, rank
from tests.api.routes.test_orbitsim import Case
from tests.api.routes.test_orbitsim import case as case

NOW = datetime(2026, 1, 1, tzinfo=UTC)


@pytest.mark.parametrize(
    ("hours", "expected"),
    [(None, "medium"), (-1, "medium"), (0, "medium"), (72, "medium"), (73, "low")],
)
def test_warning_deadlines(hours: int | None, expected: str) -> None:
    due = NOW + timedelta(hours=hours) if hours is not None else None
    tier, reason = rank(
        False, AssetCriticality.low, None, "preventive_schedule", due, NOW, 0
    )
    assert tier == expected
    assert ("unknown" in reason) == (due is None)
    assert (
        rank(False, AssetCriticality.low, None, "preventive_schedule", due, NOW, 500)[0]
        == "medium"
    )


def test_priority_boundaries() -> None:
    low = AssetCriticality.low
    assert rank(True, low, None, "inspection", None, NOW, 0)[0] == "critical"
    assert (
        rank(True, low, None, "preventive_schedule", NOW - timedelta(days=7), NOW, 0)[0]
        == "critical"
    )
    assert (
        rank(
            True,
            low,
            None,
            "preventive_schedule",
            NOW - timedelta(days=7) + timedelta(seconds=1),
            NOW,
            0,
        )[0]
        == "high"
    )
    assert (
        rank(True, low, WorkOrderPriority.high, "work_order", None, NOW, 0)[0]
        == "critical"
    )
    assert (
        rank(True, AssetCriticality.high, None, "compliance_requirement", None, NOW, 0)[
            0
        ]
        == "high"
    )
    assert (
        rank(True, AssetCriticality.high, None, "compliance_requirement", None, NOW, 1)[
            0
        ]
        == "critical"
    )


def test_scoped_actions_and_ordering(case: Case, db: Session) -> None:
    a, b = case.asset, case.other
    org = a.organization_id
    user = a.created_by_user_id
    root = case.url.split("/assets/")[0]

    def actions() -> dict[str, Any]:
        res = case.client.get(root + "/actions", headers=case.headers)
        assert res.status_code == 200
        body: dict[str, Any] = res.json()
        assert body["policy_version"] == "readiness-policy-v2"
        return body

    assert actions()["items"] == []
    a.criticality = "high"
    b.criticality = "low"
    c = Asset(
        asset_code="C",
        name="Third",
        status="active",
        criticality="low",
        department_id=a.department_id,
        organization_id=org,
        created_by_user_id=user,
    )
    db.add(c)
    db.flush()
    shared = ComplianceRequirement(
        organization_id=org, created_by_user_id=user, title="Shared permit"
    )
    order = WorkOrder(
        asset_id=a.id,
        organization_id=org,
        created_by_user_id=user,
        wo_number="WO-A",
        title="Repair",
        description="Review",
        priority="low",
    )
    pm = PreventiveSchedule(
        asset_id=b.id,
        organization_id=org,
        created_by_user_id=user,
        title="Service",
        next_due_date=datetime.now(UTC) - timedelta(days=1),
    )
    db.add_all([order, shared, pm])

    def connect(start: UUID, end: UUID) -> None:
        db.add(
            AssetDependency(
                organization_id=org,
                source_id=start,
                target_id=end,
                kind="Power",
                description="Synthetic test",
            )
        )

    connect(a.id, b.id)
    connect(b.id, c.id)
    connect(c.id, a.id)
    db.commit()
    scoped = actions()["items"]
    assert len(scoped) == 3
    assert all(x["asset_id"] != str(b.id) for x in scoped)
    assert all(
        x["direct"] == x["indirect"] == 0 for x in scoped if x["asset_id"] == str(a.id)
    )
    assert scoped[0]["priority"] == "high"
    case.member.role = "auditor"
    db.commit()
    visible = actions()["items"]
    assert visible[0]["priority"] == "critical"
    assert visible[0]["direct"] == visible[0]["indirect"] == 1
    assert visible[0]["intervention"] is None
    assert len({(x["record_id"], x["asset_id"]) for x in visible}) == len(visible) == 5
    assert visible[-1]["work_priority"] == "low" and visible[-1]["priority"] == "medium"
    assert visible[-1]["severity"] == "warning"
    assert actions()["items"] == visible
    assert (
        case.client.post(
            root + "/dependencies",
            headers=case.headers,
            json={
                "source_id": str(a.id),
                "target_id": str(c.id),
                "kind": "Power",
                "description": "Synthetic test",
            },
        ).status_code
        == 403
    )
    case.member.role = "asset_manager"
    connect(a.id, c.id)
    order.priority = "critical"
    db.commit()
    first = actions()["items"][0]
    assert first["record_id"] == str(order.id)
    assert (first["direct"], first["indirect"]) == (2, 0)
    baseline = case.run()
    result = case.run(first["intervention"], revision=baseline["revision"])
    assert result["after"]["state"] == "not_ready"
    assert actions()["items"][0] == first
    order.status = "resolved"
    failure = Inspection(
        asset_id=a.id,
        organization_id=org,
        created_by_user_id=user,
        title="Check",
        status="completed",
        outcome="fail",
        linked_work_order_id=order.id,
        completed_at=NOW,
    )
    db.add(failure)
    db.commit()
    inspection = next(x for x in actions()["items"] if x["record_type"] == "inspection")
    assert inspection["deadline_status"] == "unknown"
    assert inspection["intervention"] == first["intervention"]
    all_assets = [a, b, c]
    for asset in all_assets:
        db.refresh(asset)
    statements: list[str] = []

    def track(_conn: Any, _cursor: Any, statement: str, *_args: Any) -> None:
        statements.append(statement)

    engine = db.get_bind()
    event.listen(engine, "before_cursor_execute", track)
    try:
        for batch in ([a], all_assets):
            statements.clear()
            ranked = prioritize(db, org, batch, NOW)
            assert len(statements) == 6
            assert all(sql.lstrip().upper().startswith("SELECT") for sql in statements)
            assert ranked == prioritize(db, org, list(reversed(batch)), NOW)
    finally:
        event.remove(engine, "before_cursor_execute", track)
