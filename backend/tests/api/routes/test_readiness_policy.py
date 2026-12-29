import csv
import json
from datetime import UTC, datetime, timedelta
from typing import Any
from unittest.mock import patch
from uuid import uuid4

from sqlalchemy import event
from sqlmodel import Session

from app.core.config import settings
from app.models import (
    AssetCategory,
    ComplianceRequirement,
    Organization,
    PreventiveSchedule,
    WorkOrder,
)
from app.services.readiness import (
    evaluate_asset_readiness,
    evaluate_organization_readiness,
)
from tests.api.routes.test_orbitsim import Case
from tests.api.routes.test_orbitsim import case as case


def test_recorded_consumers(case: Case, db: Session) -> None:
    a, b = case.asset, case.other
    org = db.get(Organization, a.organization_id)
    assert org
    org.slug = "northstar-facilities"
    case.member.role = "asset_manager"
    cat = AssetCategory(organization_id=org.id, code="LAB", name="Lab equipment")
    foreign = Organization(
        name="Outside", slug=str(uuid4()), created_by_user_id=a.created_by_user_id
    )
    db.add_all([cat, foreign])
    db.flush()
    a.category_id = cat.id
    shared = ComplianceRequirement(
        organization_id=org.id, created_by_user_id=a.created_by_user_id, title="Shared"
    )
    category = ComplianceRequirement(
        organization_id=org.id,
        created_by_user_id=a.created_by_user_id,
        title="Lab",
        category_id=cat.id,
    )
    outside = ComplianceRequirement(
        organization_id=foreign.id,
        created_by_user_id=a.created_by_user_id,
        title="Outside",
    )
    order = WorkOrder(
        organization_id=org.id,
        created_by_user_id=a.created_by_user_id,
        asset_id=a.id,
        wo_number="WO-1",
        title="Repair",
        description="Fix unit",
        priority="high",
    )
    due = PreventiveSchedule(
        organization_id=org.id,
        created_by_user_id=a.created_by_user_id,
        asset_id=b.id,
        title="Check",
        next_due_date=datetime.now(UTC) + timedelta(days=10),
    )
    db.add_all([shared, category, outside, order, due])
    db.commit()
    now = datetime.now(UTC)
    singles = [evaluate_asset_readiness(db, org.id, x, now=now) for x in (a, b)]
    engine = db.get_bind()
    statements: list[str] = []

    def track(_conn: Any, _cursor: Any, statement: str, *_args: Any) -> None:
        statements.append(statement)

    event.listen(engine, "before_cursor_execute", track)
    try:
        for size in (1, 2):
            statements.clear()
            assert (
                evaluate_organization_readiness(db, org.id, [a, b][:size], now=now)
                == singles[:size]
            )
            assert len(statements) == 5
    finally:
        event.remove(engine, "before_cursor_execute", track)

    root = case.url.split("/assets/")[0]

    def get(path: str) -> Any:
        response = case.client.get(root + path, headers=case.headers)
        assert response.status_code == 200
        return response.json()

    result = get("/readiness")
    assert result["policy_version"] == "readiness-policy-v2"
    assert result["summary"]["not_ready"] == 2
    for row in result["assets"]:
        passport = get(f"/assets/{row['asset_id']}/readiness")
        assert row == {**passport, "evaluated_at": result["evaluated_at"]}
    first, second = result["assets"]
    assert {f["record_id"] for f in first["blockers"]} == {
        str(x.id) for x in (category, shared, order)
    }
    assert len(second["blockers"]) == len(second["warnings"]) == 1
    actions = get("/actions")
    assert actions["blocker_count"] == 4 and actions["warning_count"] == 1
    assert {
        x["asset_id"] for x in actions["items"] if x["record_id"] == str(shared.id)
    } == {str(a.id), str(b.id)}
    zero = case.run()
    assert (
        zero["before"]
        == zero["after"]
        == {**first, "evaluated_at": zero["before"]["evaluated_at"]}
    )
    projection = case.run(f"work:{order.id}", revision=zero["revision"])
    assert len(projection["after"]["blockers"]) == 2
    assert get("/actions")["blocker_count"] == 4
    with patch.object(settings, "GEMINI_ENABLED", False):
        brief = case.client.post(case.url + "/orbit-brief", headers=case.headers).json()
        assert (
            "'not ready' under readiness-policy-v2 with 3 blocker" in brief["summary"]
        )
        assert len(brief["evidence_refs"]) == 3
    with (
        patch.object(settings, "GEMINI_ENABLED", True),
        patch.object(settings, "GEMINI_TRUSTED_DEMO_ORG_IDS", [org.id]),
        patch.object(settings, "GEMINI_API_KEY", "test"),
        patch("google.genai.Client") as provider,
    ):
        provider.return_value.models.generate_content.return_value.text = json.dumps(
            {"summary": "Ready", "referenced_ids": [str(order.id), "unknown"]}
        )
        advisory = case.client.post(
            case.url + "/orbit-brief", headers=case.headers
        ).json()
        assert advisory["mode"] == "gemini"
        assert advisory["summary"] == brief["summary"]
        assert len(advisory["evidence_refs"]) == 1
    path = "/reports/operational_readiness"
    report = get(path)
    assert report["summary"]["state_counts"] == {"not_ready": 2}
    assert get(path + "?status=ready")["summary"]["state_counts"] == {}
    assert [row[3:] for row in report["rows"]] == [
        ["not_ready", "3", "0", result["policy_version"]],
        ["not_ready", "1", "1", result["policy_version"]],
    ]
    export = case.client.get(root + path + "/export?format=csv", headers=case.headers)
    assert (
        list(csv.reader(export.content.decode("utf-8-sig").splitlines()))[-2:]
        == report["rows"]
    )
    assert case.client.get(
        root + path + "/export?format=pdf", headers=case.headers
    ).content.startswith(b"%PDF")
    case.member.role = "department_manager"
    db.commit()
    assert get("/readiness")["summary"]["not_ready"] == 1
    assert get("/actions")["blocker_count"] == 3
    assert len(get(path)["rows"]) == 1
    case.member.department_id = None
    db.commit()
    for endpoint in ("/readiness", "/actions", path):
        assert case.client.get(root + endpoint, headers=case.headers).status_code == 404
