from dataclasses import dataclass
from datetime import UTC, datetime, timedelta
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
    ComplianceRequirement,
    Department,
    Inspection,
    Organization,
    OrganizationMember,
    PreventiveSchedule,
    WorkOrder,
)
from tests.api.routes.test_organizations_isolation import _create_user_and_headers


class Reference(TypedDict):
    organization_id: UUID
    asset_id: UUID
    created_by_user_id: UUID


@dataclass
class Case:
    asset: Asset
    other: Asset
    member: OrganizationMember
    headers: dict[str, str]
    url: str
    client: TestClient

    def run(
        self, *keys: str, revision: str | None = None, status: int = 200
    ) -> dict[str, Any]:
        res = self.client.post(
            self.url + "/simulate",
            headers=self.headers,
            json={"selected": keys, "revision": revision},
        )
        assert res.status_code == status
        data: dict[str, Any] = res.json()
        return data


@pytest.fixture
def case(client: TestClient, db: Session) -> Case:
    user, auth = _create_user_and_headers(client, db, f"{uuid4()}@example.com")
    org = Organization(name="Simulation", slug=str(uuid4()), created_by_user_id=user.id)
    db.add(org)
    db.flush()
    dept = Department(organization_id=org.id, code="LAB", name="Lab")
    db.add(dept)
    db.flush()
    member = OrganizationMember(
        organization_id=org.id,
        user_id=user.id,
        role="department_manager",
        department_id=dept.id,
    )
    a, b = [
        Asset(
            asset_code=code,
            name="Test equipment",
            organization_id=org.id,
            created_by_user_id=user.id,
            criticality="critical",
            status="active",
            department_id=dept.id if code == "A" else None,
        )
        for code in ("A", "B")
    ]
    db.add_all([member, a, b])
    db.commit()
    return Case(
        a,
        b,
        member,
        auth,
        f"{settings.API_V1_STR}/organizations/{org.id}/assets/{a.id}",
        client,
    )


def test_read_only_projection(case: Case, db: Session) -> None:
    a = case.asset
    args = Reference(
        organization_id=a.organization_id,
        asset_id=a.id,
        created_by_user_id=a.created_by_user_id,
    )
    order = WorkOrder(
        **args,
        wo_number="WO-1",
        title="Safety trip",
        description="Reset required",
        priority="critical",
    )
    due = PreventiveSchedule(
        **args, title="Relay test", next_due_date=datetime.now(UTC) - timedelta(days=1)
    )
    edge = AssetDependency(
        organization_id=a.organization_id,
        source_id=a.id,
        target_id=case.other.id,
        kind="Power",
        description="Supply",
    )
    case.member.role = "asset_manager"
    db.add_all([order, due, edge])
    db.commit()
    graph = case.url.split("/assets/")[0] + "/dependencies?asset_id=" + str(a.id)
    structure = case.client.get(graph, headers=case.headers).json()
    assert len(structure["downstream"]["steps"]) == 1
    actual = case.client.get(case.url + "/readiness", headers=case.headers).json()
    verbs: list[str] = []

    def track(_conn: Any, _cursor: Any, statement: str, *_args: Any) -> None:
        verbs.append(statement.split()[0].upper())

    engine = db.get_bind()
    event.listen(engine, "before_cursor_execute", track)
    try:
        zero = case.run()
        assert zero["before"] == zero["after"]
        assert zero["before"] == {
            **actual,
            "evaluated_at": zero["before"]["evaluated_at"],
        }
        assert len(zero["before"]["blockers"]) == 2
        rev = zero["revision"]
        work, pm = f"work:{order.id}", f"maintenance:{due.id}"
        for key in (work, pm):
            partial = case.run(key, revision=rev)
            assert partial["after"]["state"] == "not_ready"
            assert len(partial["after"]["blockers"]) == len(partial["cleared"]) == 1
        full = case.run(work, pm, revision=rev)
        assert full["after"]["state"] == "ready"
        assert full["before"]["evaluated_at"] == full["after"]["evaluated_at"]
        assert full["after"] == {
            **case.run(pm, work, revision=rev)["after"],
            "evaluated_at": full["after"]["evaluated_at"],
        }
        assert case.run()["revision"] == rev
        assert case.client.get(graph, headers=case.headers).json() == structure
    finally:
        event.remove(engine, "before_cursor_execute", track)
    assert set(verbs) == {"SELECT"}
    db.expire_all()
    assert order.status == "open" and due.last_completed_at is None
    order.status = "in_progress"
    db.commit()
    case.run(work, revision=rev, status=409)


def test_scope_and_invalid_selections(case: Case, db: Session) -> None:
    a = case.asset
    outside = Organization(
        name="Unrelated", slug=str(uuid4()), created_by_user_id=a.created_by_user_id
    )
    db.add(outside)
    db.flush()
    foreign = Asset(
        organization_id=outside.id,
        asset_code="PRIVATE",
        name="Private equipment",
        created_by_user_id=a.created_by_user_id,
    )
    db.add(foreign)
    hidden = WorkOrder(
        organization_id=a.organization_id,
        asset_id=case.other.id,
        created_by_user_id=a.created_by_user_id,
        wo_number="WO-2",
        title="Private job",
        description="Different department",
    )
    db.add(hidden)
    db.commit()
    zero = case.run()
    assert not zero["options"] and zero["before"]["state"] == "insufficient_evidence"
    case.run(f"work:{hidden.id}", revision=zero["revision"], status=409)
    case.run("bad", status=409)
    assert (
        case.client.post(case.url + "/simulate", json={"selected": []}).status_code
        == 401
    )
    for url in [
        case.url.replace(str(a.id), str(case.other.id)),
        case.url.replace(str(a.id), str(foreign.id)),
        case.url.replace(str(a.organization_id), str(outside.id)).replace(
            str(a.id), str(foreign.id)
        ),
    ]:
        assert (
            case.client.post(
                url + "/simulate", headers=case.headers, json={"selected": []}
            ).status_code
            == 404
        )
    case.member.department_id = None
    db.commit()
    case.run(status=404)


def test_verified_work_is_not_proof_of_readiness(case: Case, db: Session) -> None:
    a = case.asset
    a.status = "in_maintenance"
    order = WorkOrder(
        organization_id=a.organization_id,
        asset_id=a.id,
        created_by_user_id=a.created_by_user_id,
        wo_number="WO-4",
        title="Fix seal",
        description="Replace seal",
        status="on_hold",
    )
    db.add(order)
    db.commit()
    zero = case.run()
    result = case.run(f"work:{order.id}", revision=zero["revision"])
    assert result["before"]["state"] == "not_ready"
    assert result["after"]["lifecycle_status"] == "active"
    assert result["after"]["state"] == "insufficient_evidence"
    db.refresh(a)
    assert a.status == "in_maintenance"


def test_inspections_missing_evidence_and_retired(case: Case, db: Session) -> None:
    a = case.asset
    a.status = "in_maintenance"
    args = Reference(
        organization_id=a.organization_id,
        asset_id=a.id,
        created_by_user_id=a.created_by_user_id,
    )
    order = WorkOrder(
        **args,
        wo_number="WO-3",
        title="Replace fuse",
        description="Repair",
        status="resolved",
    )
    req = ComplianceRequirement(**args, title="Permit")
    db.add_all([req, order])
    db.flush()
    for linked in [order.id, None]:
        db.add(
            Inspection(
                **args,
                title="Electrical",
                outcome="fail",
                status="completed",
                linked_work_order_id=linked,
            )
        )
    db.commit()
    zero = case.run()
    assert len(zero["options"]) == 1
    result = case.run(f"work:{order.id}", revision=zero["revision"])
    assert result["after"]["lifecycle_status"] == "in_maintenance"
    assert [f["record_type"] for f in result["after"]["blockers"]] == [
        "asset",
        "inspection",
        "compliance_requirement",
    ]
    a.status = "retired"
    db.commit()
    retired = case.run()
    assert retired["before"]["state"] == "not_applicable" and not retired["options"]
    case.run(f"work:{order.id}", revision=zero["revision"], status=409)


@pytest.mark.parametrize("decision", ["verified", "pending", "rejected"])
def test_mandatory_document_and_due_window(
    case: Case, db: Session, decision: str
) -> None:
    a = case.asset
    args = Reference(
        organization_id=a.organization_id,
        asset_id=a.id,
        created_by_user_id=a.created_by_user_id,
    )
    req = ComplianceRequirement(**args, title="Mandatory calibration")
    db.add(req)
    db.flush()
    old = datetime.now(UTC) - timedelta(days=2)
    doc = AssetDocument(
        **args,
        title="Calibration",
        requirement_id=req.id,
        verification_status=decision,
        expiry_date=old if decision == "verified" else None,
    )
    pm = PreventiveSchedule(
        **args, title="Daily check", next_due_date=old, interval_unit="daily"
    )
    db.add_all([doc, pm])
    db.commit()
    zero = case.run()
    key = f"document:{doc.id}"
    case.run(key, key, revision=zero["revision"], status=409)
    full = case.run(key, f"maintenance:{pm.id}", revision=zero["revision"])
    assert full["after"]["state"] == "attention_required"
    assert full["introduced"][0]["record_id"] == str(pm.id)
    assert not full["after"]["blockers"]
    db.refresh(doc)
    assert doc.verification_status == decision and doc.current_version == 1
    doc.current_version = 2
    db.commit()
    case.run(key, revision=zero["revision"], status=409)
