"""Remaining industrial workflow and integrity acceptance against disposable PostgreSQL."""

import base64
import csv
import re
import zlib
from concurrent.futures import ThreadPoolExecutor
from datetime import UTC, datetime, timedelta
from pathlib import Path
from typing import Any
from uuid import UUID, uuid4

import pytest
from fastapi.testclient import TestClient
from sqlmodel import Session

from app.core.config import settings
from app.models import Organization
from app.services import storage
from tests.api.routes.test_organizations_isolation import _create_user_and_headers


class Plant:
    def __init__(
        self, client: TestClient, db: Session, admin: dict[str, str] | None = None
    ) -> None:
        self.client = client
        self.db = db
        self.admin = admin or self.account()
        created = client.post(
            f"{settings.API_V1_STR}/organizations/",
            headers=self.admin,
            json={"name": "Industrial test plant", "slug": str(uuid4())},
        )
        assert created.status_code == 201
        self.id = created.json()["id"]
        self.url = f"{settings.API_V1_STR}/organizations/{self.id}"
        self.sites = [
            self.post("/sites", {"name": f"Site {i}", "code": f"S{i}"}) for i in (1, 2)
        ]
        self.depts = [
            self.post(
                "/departments",
                {"name": f"Department {i}", "code": f"D{i}", "site_id": site["id"]},
            )
            for i, site in enumerate(self.sites)
        ]
        self.asset = self.post(
            "/assets",
            {
                "name": "Industrial pump",
                "asset_code": "IND-PUMP",
                "status": "active",
                "purchase_cost": 8500,
                "site_id": self.sites[0]["id"],
                "department_id": self.depts[0]["id"],
            },
        )

    def account(self) -> dict[str, str]:
        return _create_user_and_headers(self.client, self.db, f"{uuid4()}@example.com")[
            1
        ]

    def role(self, role: str, department: str | None = None) -> dict[str, str]:
        user, auth = _create_user_and_headers(
            self.client, self.db, f"{uuid4()}@example.com"
        )
        self.post(
            "/members", {"email": user.email, "role": role, "department_id": department}
        )
        return auth

    def post(
        self,
        path: str,
        data: dict[str, Any],
        status: int = 201,
        headers: dict[str, str] | None = None,
    ) -> dict[str, Any]:
        response = self.client.post(
            self.url + path, json=data, headers=headers or self.admin
        )
        assert response.status_code == status, (path, response.json())
        payload: dict[str, Any] = response.json()
        return payload

    def get(self, path: str, headers: dict[str, str] | None = None) -> dict[str, Any]:
        response = self.client.get(self.url + path, headers=headers or self.admin)
        assert response.status_code == 200, (path, response.json())
        payload: dict[str, Any] = response.json()
        return payload


@pytest.fixture
def plant(client: TestClient, db: Session) -> Plant:
    return Plant(client, db)


def test_transfer_authorization_history_and_concurrent_approval(plant: Plant) -> None:
    manager = plant.role("asset_manager")
    own_department = plant.role("department_manager", plant.depts[0]["id"])
    other_department = plant.role("department_manager", plant.depts[1]["id"])
    technician = plant.role("technician")
    auditor = plant.role("auditor")
    outsider = plant.account()
    client = plant.client
    asset = plant.asset
    body = {
        "asset_id": asset["id"],
        "to_site_id": plant.sites[1]["id"],
        "to_department_id": plant.depts[1]["id"],
        "reason": "Planned relocation",
    }
    for auth in (technician, auditor, outsider, other_department):
        plant.post(
            "/transfers",
            body,
            404 if auth in (outsider, other_department) else 403,
            auth,
        )
    rejected = plant.post("/transfers", body, headers=own_department)
    rejected_path = f"/transfers/{rejected['id']}"
    assert plant.get("/transfers", other_department)["count"] == 0
    plant.post(rejected_path + "/approve", {}, 404, other_department)
    plant.post(rejected_path + "/reject", {}, 200, manager)
    plant.post(rejected_path + "/receive", {}, 400, technician)
    path = f"/assets/{asset['id']}"
    assert plant.get(path)["department_id"] == plant.depts[0]["id"]
    pending = plant.post("/transfers", body, headers=manager)
    pending_path = f"/transfers/{pending['id']}"
    plant.post("/transfers", body, 409, manager)
    with ThreadPoolExecutor(max_workers=2) as pool:
        responses = list(
            pool.map(
                lambda _: client.post(
                    plant.url + pending_path + "/approve", json={}, headers=manager
                ),
                range(2),
            )
        )
    assert sorted(response.status_code for response in responses) == [200, 400]
    assert plant.get(path)["site_id"] == plant.sites[0]["id"]
    plant.post(pending_path + "/receive", {}, 403, auditor)
    completed = plant.post(pending_path + "/receive", {}, 200, technician)
    assert completed["status"] == "completed"
    plant.post(pending_path + "/receive", {}, 400, technician)
    after = plant.get(path, other_department)
    assert (after["site_id"], after["department_id"]) == (
        plant.sites[1]["id"],
        plant.depts[1]["id"],
    )
    assert client.get(plant.url + path, headers=own_department).status_code == 404
    for events in (plant.get(path + "/events")["data"], plant.get("/audit")["items"]):
        kinds = [event["event_type"] for event in events]
        assert kinds.count("transfer_requested") == 2
        for kind in ("transfer_approved", "transfer_rejected", "transfer_completed"):
            assert kinds.count(kind) == 1


def test_stale_transfer_does_not_overwrite_location(plant: Plant) -> None:
    path = f"/assets/{plant.asset['id']}"
    transfer = plant.post(
        "/transfers",
        {
            "asset_id": plant.asset["id"],
            "to_site_id": plant.sites[1]["id"],
            "reason": "Planned relocation",
        },
    )
    transfer_path = f"/transfers/{transfer['id']}"
    plant.post(transfer_path + "/approve", {}, 200)
    new_site = plant.post("/sites", {"name": "Unexpected relocation", "code": "S3"})
    updated = plant.client.patch(
        plant.url + path, headers=plant.admin, json={"site_id": new_site["id"], "expected_updated_at": plant.get(path)["updated_at"]}
    )
    assert updated.status_code == 200
    plant.post(transfer_path + "/receive", {}, 409)
    assert plant.get(path)["site_id"] == new_site["id"]
    plant.post(transfer_path + "/reject", {}, 400)
    auditor = plant.role("auditor")
    reason = {"reason": "Source site has changed"}
    plant.post(transfer_path + "/cancel", reason, 403, auditor)
    plant.post(transfer_path + "/cancel", {"reason": "   "}, 422)
    cancelled = plant.post(transfer_path + "/cancel", reason, 200)
    assert (
        cancelled["status"] == "cancelled"
        and cancelled["cancellation_reason"] == reason["reason"]
    )
    plant.post(transfer_path + "/receive", {}, 400)
    assert plant.get("/transfers")["data"][0]["status"] == "cancelled"
    events = plant.get(path + "/events")["data"]
    assert any(event["event_type"] == "transfer_cancelled" for event in events)


def test_custodian_transfer_rechecks_original_and_destination_membership(
    plant: Plant,
) -> None:
    client = plant.client
    passport = f"/assets/{plant.asset['id']}"
    destination = plant.role("technician")
    recipient = client.get(
        settings.API_V1_STR + "/users/me", headers=destination
    ).json()["id"]
    manager = client.get(settings.API_V1_STR + "/users/me", headers=plant.admin).json()[
        "id"
    ]
    body = {
        "asset_id": plant.asset["id"],
        "to_custodian_user_id": recipient,
        "reason": "Custody handover",
    }
    first = plant.post("/transfers", body)
    path = f"/transfers/{first['id']}"
    plant.post(path + "/approve", {}, 200)
    assert (
        client.patch(
            plant.url + passport,
            headers=plant.admin,
            json={"custodian_user_id": manager, "expected_updated_at": plant.get(passport)["updated_at"]},
        ).status_code
        == 200
    )
    plant.post(path + "/receive", {}, 409)
    assert plant.get(passport)["custodian_user_id"] == manager
    plant.post(path + "/cancel", {"reason": "Custodian was changed"}, 200)
    second = plant.post("/transfers", body)
    path = f"/transfers/{second['id']}"
    plant.post(path + "/approve", {}, 200)
    member = next(
        row for row in plant.get("/members")["data"] if row["user_id"] == recipient
    )
    assert (
        client.delete(
            plant.url + f"/members/{member['id']}", headers=plant.admin
        ).status_code
        == 200
    )
    plant.post(path + "/receive", {}, 400)
    assert plant.get(passport)["custodian_user_id"] == manager


def test_post_maintenance_evidence_versions_and_exports(
    plant: Plant, tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    monkeypatch.setattr(storage, "_LOCAL_VAULT_ROOT", tmp_path)
    tech = plant.role("technician")
    auditor = plant.role("auditor")
    other_dept = plant.role("department_manager", plant.depts[1]["id"])
    asset_id = plant.asset["id"]
    path = f"/assets/{asset_id}"
    client = plant.client
    now = datetime.now(UTC)
    schedule = plant.post(
        "/preventive-schedules",
        {
            "asset_id": asset_id,
            "title": "Monthly inspection",
            "interval_unit": "monthly",
            "next_due_date": (now - timedelta(days=2)).isoformat(),
        },
    )
    pm_path = f"/preventive-schedules/{schedule['id']}/complete"
    completion = {"expected_due_date": schedule["next_due_date"], "expense_amount": 85}
    plant.post(pm_path, completion, 403, auditor)
    record = plant.post(pm_path, completion, 200, tech)
    assert record["due_date"] == schedule["next_due_date"]
    schedules = plant.get("/preventive-schedules")["data"]
    assert datetime.fromisoformat(schedules[0]["next_due_date"]) > now
    assert plant.get("/maintenance-records")["data"][0]["id"] == record["id"]
    assert plant.get("/maintenance-records", other_dept)["count"] == 0
    inspection = plant.post(
        "/inspections", {"asset_id": asset_id, "title": "Functional check"}
    )
    inspection_path = f"/inspections/{inspection['id']}"
    plant.post(
        inspection_path + "/complete",
        {"outcome": "fail", "findings": "Observed leak"},
        200,
        tech,
    )
    convert = inspection_path + "/convert-to-work-order"
    with ThreadPoolExecutor(max_workers=2) as pool:
        responses = list(
            pool.map(
                lambda _: client.post(plant.url + convert, json={}, headers=tech),
                range(2),
            )
        )
    assert [response.status_code for response in responses] == [200, 200]
    assert responses[0].json()["id"] == responses[1].json()["id"]
    assert plant.get("/work-orders")["count"] == 1
    plant.post(inspection_path + "/complete", {"outcome": "pass"}, 409, tech)

    requirement = plant.post(
        "/compliance/requirements",
        {"asset_id": asset_id, "title": "Pressure certificate"},
    )
    first = b"%PDF-1.4\n% First certificate\n%%EOF"
    second = b"%PDF-1.4\n% Renewal certificate\n%%EOF"
    upload = client.post(
        plant.url + path + "/documents",
        headers=tech,
        files={"file": ("certificate.pdf", first, "application/pdf")},
        data={"title": "Pressure certificate", "requirement_id": requirement["id"]},
    )
    assert upload.status_code == 201, upload.json()
    doc_path = f"/documents/{upload.json()['id']}"
    plant.post(doc_path + "/verify", {"status": "verified"}, 403, tech)
    plant.post(doc_path + "/verify", {"status": "verified"}, 200)
    renewed = client.post(
        plant.url + doc_path + "/renew",
        headers=tech,
        files={"file": ("renewal.pdf", second, "application/pdf")},
        data={"expiry_date": (now + timedelta(days=90)).isoformat()},
    )
    assert renewed.status_code == 200, renewed.json()
    assert renewed.json()["verification_status"] == "pending"
    assert renewed.json()["current_version"] == 2
    plant.post(
        doc_path + "/verify", {"status": "rejected", "notes": "Check issuer"}, 200
    )
    plant.post(doc_path + "/verify", {"status": "verified"}, 200)
    for version, content in ((1, first), (2, second)):
        assert (
            client.get(
                plant.url + doc_path + f"/download?version={version}", headers=auditor
            ).content
            == content
        )
    assert (
        client.get(plant.url + doc_path + "/download", headers=other_dept).status_code
        == 404
    )

    photo = base64.b64decode(
        "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVQIHWP4z8DwHwAFgAI/ScLbtAAAAABJRU5ErkJggg=="
    )
    photo_response = client.post(
        plant.url + path + "/photo",
        headers=plant.admin,
        files={"file": ("label.png", photo, "image/png")},
    )
    assert photo_response.status_code == 200, photo_response.json()
    assert client.get(plant.url + path + "/photo", headers=auditor).content == photo
    assert (
        client.get(plant.url + path + "/photo", headers=other_dept).status_code == 404
    )
    assert client.get(plant.url + path + "/photo").status_code == 401

    report = "/reports/asset_inventory"
    inventory = plant.get(report)
    assert inventory["rows"][0][0] == "IND-PUMP"
    csv_file = client.get(plant.url + report + "/export?format=csv", headers=auditor)
    assert csv_file.status_code == 200
    assert list(csv.reader(csv_file.content.decode("utf-8-sig").splitlines())) == [
        inventory["columns"],
        *inventory["rows"],
    ]
    # An international workspace title exercises the built-in PDF font boundary.
    org = plant.db.get(Organization, UUID(plant.id))
    assert org
    org.name = "Industrial plant – München"
    plant.db.add(org)
    plant.db.commit()
    pdf = client.get(plant.url + report + "/export?format=pdf", headers=auditor)
    assert pdf.status_code == 200 and pdf.content.startswith(b"%PDF")
    streams = re.findall(rb"stream\r?\n(.*?)\r?\nendstream", pdf.content, re.S)
    page_text = b"\n".join(zlib.decompress(stream) for stream in streams)
    for expected in (b"IND-PUMP", b"Industrial pump", b"8500.00"):
        assert expected in page_text


def test_unassigned_department_manager_has_no_asset_scope(plant: Plant) -> None:
    auth = plant.role("department_manager")
    asset = f"/assets/{plant.asset['id']}"
    for url in (
        "/assets",
        asset,
        asset + "/photo",
        "/costs/summary",
        "/compliance/overview",
        "/audit",
        "/transfers",
    ):
        response = plant.client.get(plant.url + url, headers=auth)
        assert response.status_code == 404, url


def test_sole_admin_cannot_delete_account(plant: Plant) -> None:
    result = plant.client.delete(f"{settings.API_V1_STR}/users/me", headers=plant.admin)
    assert result.status_code == 409
    assert plant.get("/members")["count"] == 1


def test_photo_key_is_bound_to_its_own_asset(plant: Plant) -> None:
    asset_id = plant.asset["id"]
    path = f"/assets/{asset_id}/photo"
    # Stale metadata pointing at a different asset is withheld before reaching storage.
    other_asset = plant.post(
        "/assets", {"name": "Other", "asset_code": "BINDING-OTHER"}
    )
    old_key = f"{plant.id}/photos/{other_asset['id']}/{uuid4().hex}.png"
    updated = plant.client.patch(
        plant.url + f"/assets/{asset_id}",
        headers=plant.admin,
        json={"photo_url": old_key, "expected_updated_at": plant.asset["updated_at"]},
    )
    assert updated.status_code == 200
    assert plant.client.get(plant.url + path, headers=plant.admin).status_code == 404
