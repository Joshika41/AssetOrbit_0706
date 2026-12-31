from datetime import UTC, datetime, timedelta
from decimal import Decimal
from pathlib import Path
from uuid import uuid4

import pytest
from fastapi.testclient import TestClient
from sqlmodel import Session

from app.core.config import settings
from app.services import storage
from tests.api.routes.test_industrial_workflows import Plant
from tests.api.routes.test_industrial_workflows import plant as plant


def test_full_lifecycle_across_roles(
    client: TestClient, db: Session, tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    monkeypatch.setattr(storage, "_LOCAL_VAULT_ROOT", tmp_path)
    monkeypatch.setattr(settings, "GEMINI_ENABLED", False)
    api = settings.API_V1_STR
    email = f"{uuid4()}@example.com"
    password = str(uuid4())
    assert (
        client.post(
            api + "/users/signup", json={"email": email, "password": password}
        ).status_code
        == 200
    )
    signed_in = client.post(
        api + "/login/access-token", data={"username": email, "password": password}
    )
    assert signed_in.status_code == 200
    plant = Plant(
        client, db, {"Authorization": f"Bearer {signed_in.json()['access_token']}"}
    )
    manager = plant.role("asset_manager")
    department = plant.role("department_manager", plant.depts[0]["id"])
    technician = plant.role("technician")
    auditor = plant.role("auditor")
    technician_id = client.get(api + "/users/me", headers=technician).json()["id"]
    asset = plant.asset["id"]
    passport = f"/assets/{asset}"
    category = plant.post("/asset-categories", {"name": "Pumps", "code": "PUMP"})
    installed = "2024-06-01T00:00:00Z"
    edited = client.patch(
        plant.url + passport,
        headers=manager,
        json={"category_id": category["id"], "installation_date": installed},
    )
    assert edited.status_code == 200
    installation_date = plant.get(passport, department)["installation_date"]
    assert datetime.fromisoformat(installation_date) == datetime.fromisoformat(
        installed
    )
    expiry = (datetime.now(UTC) + timedelta(days=100)).isoformat()
    schedule = plant.post(
        "/preventive-schedules",
        {"asset_id": asset, "title": "Pump service", "next_due_date": expiry},
        headers=manager,
    )
    plant.post(
        f"/preventive-schedules/{schedule['id']}/complete",
        {"expense_amount": 85},
        200,
        technician,
    )
    requirement = plant.post(
        "/compliance/requirements",
        {"asset_id": asset, "title": "Pump certification"},
        headers=manager,
    )
    assert plant.get(passport + "/readiness")["state"] == "not_ready"
    certificate = b"%PDF-1.4\n% Synthetic certificate\n%%EOF"
    uploaded = client.post(
        plant.url + passport + "/documents",
        headers=technician,
        files={"file": ("certificate.pdf", certificate, "application/pdf")},
        data={
            "title": "Certification",
            "requirement_id": requirement["id"],
            "expiry_date": expiry,
        },
    )
    assert uploaded.status_code == 201, uploaded.text
    plant.post(
        f"/documents/{uploaded.json()['id']}/verify",
        {"status": "verified"},
        200,
        manager,
    )

    inspection = plant.post(
        "/inspections", {"asset_id": asset, "title": "Leak check"}, headers=manager
    )
    check = f"/inspections/{inspection['id']}"
    plant.post(
        check + "/complete", {"outcome": "fail", "findings": "Leak"}, 200, technician
    )
    order = plant.post(check + "/convert-to-work-order", {}, 200, technician)
    work = f"/work-orders/{order['id']}"
    assigned = client.patch(
        plant.url + work,
        headers=manager,
        json={"assigned_to_user_id": technician_id, "priority": "high"},
    )
    assert assigned.status_code == 200
    supply = plant.post(
        "/assets", {"name": "Supply unit", "asset_code": "SUPPLY"}, headers=manager
    )
    edge = plant.post(
        "/dependencies",
        {
            "source_id": supply["id"],
            "target_id": asset,
            "kind": "Water",
            "description": "Supplies pump",
        },
        headers=manager,
    )
    graph = plant.get(f"/dependencies?asset_id={asset}", auditor)
    assert graph["edges"][0]["id"] == edge["id"]
    assert graph["upstream"]["steps"][0]["asset_id"] == supply["id"]
    assert plant.get(f"/dependencies?asset_id={asset}", department)["edges"] == []
    baseline = plant.get(passport + "/readiness")
    assert baseline["state"] == "not_ready"
    assert any(
        row["record_id"] == order["id"]
        for row in plant.get("/actions", manager)["items"]
    )
    simulator = passport + "/simulate"
    snapshot = plant.post(simulator, {"selected": []}, 200, manager)
    projection = plant.post(
        simulator,
        {"selected": [f"work:{order['id']}"], "revision": snapshot["revision"]},
        200,
        manager,
    )
    assert projection["before"]["state"] == baseline["state"]
    assert len(projection["after"]["blockers"]) < len(baseline["blockers"])
    assert plant.get(passport + "/readiness")["state"] == "not_ready"

    for target in ("in_progress", "resolved"):
        update = client.patch(
            plant.url + work,
            headers=technician,
            json={"status": target, "expense_amount": 125},
        )
        assert update.status_code == 200, update.text
    for role, expected in ((auditor, 403), (technician, 403), (manager, 200)):
        response = client.patch(
            plant.url + work, headers=role, json={"status": "verified"}
        )
        assert response.status_code == expected, response.text
    final = plant.get(passport + "/readiness", auditor)
    assert final["state"] == "ready"
    summary = next(
        row for row in plant.get("/readiness")["assets"] if row["asset_id"] == asset
    )
    assert summary["state"] == final["state"]
    assert not any(
        row["asset_id"] == asset for row in plant.get("/actions", manager)["items"]
    )
    advisory = plant.post(passport + "/orbit-brief", {}, 200, manager)
    assert (
        advisory["mode"] == "rule_based"
        and "'ready' under readiness-policy-v2" in advisory["summary"]
    )

    transfer = plant.post(
        "/transfers",
        {
            "asset_id": asset,
            "to_site_id": plant.sites[1]["id"],
            "to_department_id": plant.depts[1]["id"],
            "reason": "Relocation",
        },
        headers=department,
    )
    path = f"/transfers/{transfer['id']}"
    plant.post(path + "/approve", {}, 200, manager)
    plant.post(path + "/receive", {}, 200, technician)
    assert plant.get(passport, auditor)["department_id"] == plant.depts[1]["id"]
    assert client.get(plant.url + passport, headers=department).status_code == 404
    costs = plant.get(passport + "/costs", auditor)
    assert Decimal(costs["total_recorded_ownership_cost"]) == Decimal("8710.00")
    assert any(
        row[0] == "IND-PUMP"
        for row in plant.get("/reports/asset_inventory", auditor)["rows"]
    )
    plant.post(passport + "/archive", {}, 200, manager)
    assert plant.get(passport, auditor)["status"] == "retired"
    assert plant.get(passport + "/readiness", auditor)["state"] == "not_applicable"
    for records in (
        plant.get(passport + "/events")["data"],
        plant.get("/audit", auditor)["items"],
    ):
        assert {"transfer_completed", "work_order_updated", "archived"} <= {
            event["event_type"] for event in records
        }


def test_observed_retry_and_retirement_leave_operational_side_effects(
    plant: Plant,
) -> None:
    """Characterize existing gaps for owner review. These are not desired outcomes."""
    asset = plant.asset["id"]
    passport = f"/assets/{asset}"
    schedule = plant.post(
        "/preventive-schedules",
        {
            "asset_id": asset,
            "title": "Check",
            "next_due_date": datetime.now(UTC).isoformat(),
        },
    )
    complete = f"/preventive-schedules/{schedule['id']}/complete"
    first = plant.post(complete, {"expense_amount": 85}, 200)
    repeated = plant.post(complete, {"expense_amount": 85}, 200)
    assert repeated["id"] != first["id"] and repeated["due_date"] != first["due_date"]
    assert Decimal(
        plant.get(passport + "/costs")["preventive_maintenance_cost"]
    ) == Decimal("170.00")

    work = plant.post(
        "/work-orders",
        {
            "asset_id": asset,
            "title": "Outstanding repair",
            "description": "Replace gasket",
            "priority": "high",
        },
    )
    plant.post(passport + "/archive", {}, 200)
    assert plant.get(passport + "/readiness")["state"] == "not_applicable"
    assert plant.get("/work-orders")["data"][0]["status"] == work["status"]
    assert (
        plant.client.patch(
            plant.url + f"/work-orders/{work['id']}",
            headers=plant.admin,
            json={"status": "in_progress"},
        ).status_code
        == 200
    )


def test_observed_preventive_expense_is_counted_under_asset_currency(
    plant: Plant,
) -> None:
    """Demonstrate mislabelled costs without requiring a choice of exchange policy."""
    asset = plant.asset["id"]
    schedule = plant.post(
        "/preventive-schedules",
        {
            "asset_id": asset,
            "title": "Test service",
            "next_due_date": datetime.now(UTC).isoformat(),
        },
    )
    record = plant.post(
        f"/preventive-schedules/{schedule['id']}/complete",
        {"expense_amount": 50, "currency": "EUR"},
        200,
    )
    assert record["currency"] == "EUR"
    costs = plant.get(f"/assets/{asset}/costs")
    assert costs["currency"] == plant.asset["currency"] == "USD"
    assert Decimal(costs["preventive_maintenance_cost"]) == Decimal("50.00")
