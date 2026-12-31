from concurrent.futures import ThreadPoolExecutor
from datetime import UTC, datetime, timedelta
from decimal import Decimal
from pathlib import Path
from uuid import UUID, uuid4

import pytest
from fastapi.testclient import TestClient
from sqlmodel import Session

from app.core.config import settings
from app.models import MaintenanceRecord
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
        json={
            "category_id": category["id"],
            "installation_date": installed,
            "expected_updated_at": plant.asset["updated_at"],
        },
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
        {"expected_due_date": schedule["next_due_date"], "expense_amount": 85},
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


def test_preventive_completion_is_idempotent(plant: Plant) -> None:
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
    body = {
        "expected_due_date": schedule["next_due_date"],
        "expense_amount": "85.01",
        "notes": "Inspected",
    }
    with ThreadPoolExecutor(max_workers=2) as pool:
        first, repeated = pool.map(lambda _: plant.post(complete, body, 200), range(2))
    assert first["id"] == repeated["id"]
    plant.post(complete, {**body, "expense_amount": "99"}, 409)
    assert plant.get("/maintenance-records")["count"] == 1
    assert Decimal(
        plant.get(passport + "/costs")["preventive_maintenance_cost"]
    ) == Decimal("85.01")
    next_due = plant.get("/preventive-schedules")["data"][0]["next_due_date"]
    following = plant.post(complete, {"expected_due_date": next_due}, 200)
    assert following["id"] != first["id"]
    assert datetime.fromisoformat(following["due_date"]) == datetime.fromisoformat(
        next_due
    )


def test_retirement_requires_closing_current_work_and_transfers(plant: Plant) -> None:
    asset = plant.asset["id"]
    passport = f"/assets/{asset}"
    work = plant.post(
        "/work-orders",
        {"asset_id": asset, "title": "Repair", "description": "Replace gasket"},
    )
    transfer = plant.post(
        "/transfers",
        {"asset_id": asset, "to_site_id": plant.sites[1]["id"], "reason": "Move asset"},
    )
    error = plant.post(passport + "/archive", {}, 409)
    assert (
        work["wo_number"] in error["detail"]
        and "outstanding transfers" in error["detail"]
    )
    assert (
        plant.client.patch(
            plant.url + passport,
            headers=plant.admin,
            json={
                "status": "retired",
                "expected_updated_at": plant.get(passport)["updated_at"],
            },
        ).status_code
        == 409
    )
    assert plant.get(passport)["status"] == "active"
    for next_status in ("in_progress", "resolved", "verified"):
        assert (
            plant.client.patch(
                plant.url + f"/work-orders/{work['id']}",
                headers=plant.admin,
                json={"status": next_status},
            ).status_code
            == 200
        )
    plant.post(passport + "/archive", {}, 409)
    plant.post(f"/transfers/{transfer['id']}/reject", {}, 200)
    plant.post(passport + "/archive", {}, 200)
    assert plant.get(passport + "/readiness")["state"] == "not_applicable"
    assert plant.get("/work-orders")["data"][0]["status"] == "verified"
    assert (
        plant.client.patch(
            plant.url + f"/work-orders/{work['id']}",
            headers=plant.admin,
            json={"status": "in_progress", "reopen_reason": "Observed again"},
        ).status_code
        == 400
    )
    plant.post("/inspections", {"asset_id": asset, "title": "New inspection"}, 400)


def test_stale_asset_edit_keeps_newer_value(plant: Plant) -> None:
    path = f"/assets/{plant.asset['id']}"
    body = {"expected_updated_at": plant.get(path)["updated_at"], "name": "Newer name"}
    assert (
        plant.client.patch(plant.url + path, headers=plant.admin, json=body).status_code
        == 200
    )
    stale = plant.client.patch(
        plant.url + path, headers=plant.admin, json={**body, "name": "Stale name"}
    )
    assert stale.status_code == 409
    assert plant.get(path)["name"] == "Newer name"


def test_financial_activity_uses_asset_currency(plant: Plant) -> None:
    asset = plant.post(
        "/assets",
        {
            "name": "INR pump",
            "asset_code": "INR-PUMP",
            "currency": "INR",
            "purchase_cost": 0,
        },
    )
    path = f"/assets/{asset['id']}"
    schedule = plant.post(
        "/preventive-schedules",
        {
            "asset_id": asset["id"],
            "title": "Test service",
            "next_due_date": datetime.now(UTC).isoformat(),
        },
    )
    complete = f"/preventive-schedules/{schedule['id']}/complete"
    body = {"expected_due_date": schedule["next_due_date"], "expense_amount": "50.25"}
    plant.post(complete, {**body, "currency": "EUR"}, 422)
    assert plant.get("/maintenance-records")["count"] == 0
    assert plant.post(complete, body, 200)["currency"] == "INR"
    expense = {
        "asset_id": asset["id"],
        "expense_type": "other",
        "description": "Invoice",
        "amount": "0",
    }
    plant.post("/costs/expenses", {**expense, "currency": "USD"}, 422)
    assert plant.post("/costs/expenses", expense)["currency"] == "INR"
    work = plant.post(
        "/work-orders",
        {"asset_id": asset["id"], "title": "Test repair", "description": "Seal"},
    )
    url = plant.url + f"/work-orders/{work['id']}"
    assert (
        plant.client.patch(
            url,
            headers=plant.admin,
            json={"expense_amount": "75.01", "currency": "USD"},
        ).status_code
        == 422
    )
    update = plant.client.patch(
        url, headers=plant.admin, json={"expense_amount": "75.01"}
    )
    assert update.status_code == 200 and update.json()["currency"] == "INR"
    assert (
        plant.client.patch(
            plant.url + path,
            headers=plant.admin,
            json={"currency": "USD", "expected_updated_at": asset["updated_at"]},
        ).status_code
        == 409
    )
    costs = plant.get(path + "/costs")
    assert costs["currency"] == "INR" and Decimal(costs["acquisition_cost"]) == 0
    assert Decimal(costs["total_recorded_ownership_cost"]) == Decimal("125.26")
    summary = plant.get("/costs/summary")
    assert {
        row["currency"]: Decimal(row["total_recorded_ownership"])
        for row in summary["currency_totals"]
    } == {"INR": Decimal("125.26"), "USD": Decimal("8500.00")}
    assert [
        (row["currency"], Decimal(row["total_cost"]))
        for row in summary["monthly_expenditure"]
    ] == [("INR", Decimal("125.26"))]

    # Simulate a historic mismatch using only disposable fixture data.
    record_id = plant.get("/maintenance-records")["data"][0]["id"]
    legacy = plant.db.get(MaintenanceRecord, UUID(record_id))
    assert legacy
    legacy.currency = "EUR"
    plant.db.add(legacy)
    plant.db.commit()
    breakdown = plant.get(path + "/costs")
    assert breakdown["other_currencies"] == ["EUR"]
    assert Decimal(breakdown["total_recorded_ownership_cost"]) == Decimal("75.01")
    summary = plant.get("/costs/summary")
    assert {
        row["currency"]: Decimal(row["preventive_total"])
        for row in summary["currency_totals"]
    } == {"USD": Decimal("0"), "INR": Decimal("0"), "EUR": Decimal("50.25")}
    assert plant.db.get(MaintenanceRecord, legacy.id).currency == "EUR"

    report = plant.get("/reports/lifecycle_expenditure")
    row = next(row for row in report["rows"] if row[0] == asset["asset_code"])
    assert row[2] == "INR" and Decimal(row[-2]) == Decimal("75.01") and row[-1] == "EUR"
    brief = plant.post(path + "/orbit-brief", {}, 200)
    assert brief["mode"] == "rule_based"
    assert (
        "INR 75.01" in brief["summary"]
        and "Expenses in EUR are excluded" in brief["summary"]
    )

    scenario = {
        "asset_id": asset["id"],
        "analysis_period_years": 2,
        "immediate_repair_estimate": "25.10",
        "existing_annual_maintenance": "10.25",
        "replacement_quotation": "200",
        "replacement_annual_maintenance": "0",
    }
    plant.post("/costs/scenarios/compare", {**scenario, "currency": "USD"}, 422)
    comparison = plant.post("/costs/scenarios/compare", scenario, 200)
    assert comparison["currency"] == "INR"
    assert Decimal(comparison["retain_total_projected"]) == Decimal("45.60")
    assert Decimal(comparison["historical_total_recorded"]) == Decimal("75.01")
