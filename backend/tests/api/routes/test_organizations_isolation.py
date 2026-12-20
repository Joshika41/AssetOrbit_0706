"""Integration tests for Organization & Access Management (requires TEST_DATABASE_URL)."""

import uuid

from fastapi.testclient import TestClient
from sqlmodel import Session

from app.core.config import settings
from app.core.security import get_password_hash
from app.models import User


def _create_user_and_headers(
    client: TestClient, db: Session, email: str, password: str = "TestPass123!"
) -> tuple[User, dict[str, str]]:
    user = User(
        email=email,
        hashed_password=get_password_hash(password),
        full_name="Test User",
        is_active=True,
        is_superuser=False,
    )
    db.add(user)
    db.commit()
    db.refresh(user)

    resp = client.post(
        f"{settings.API_V1_STR}/login/access-token",
        data={"username": email, "password": password},
    )
    assert resp.status_code == 200
    token = resp.json()["access_token"]
    return user, {"Authorization": f"Bearer {token}"}


def test_organization_isolation_and_rbac_workflow(
    client: TestClient, db: Session
) -> None:
    suffix = uuid.uuid4().hex[:6]
    _owner_a, headers_a = _create_user_and_headers(
        client, db, f"owner-a-{suffix}@example.com"
    )
    _owner_b, headers_b = _create_user_and_headers(
        client, db, f"owner-b-{suffix}@example.com"
    )
    auditor_user, headers_auditor = _create_user_and_headers(
        client, db, f"auditor-{suffix}@example.com"
    )

    # Create Org A & Org B
    org_a_resp = client.post(
        f"{settings.API_V1_STR}/organizations/",
        headers=headers_a,
        json={"name": "Org Alpha", "slug": f"org-alpha-{suffix}"},
    )
    assert org_a_resp.status_code == 201
    org_a_id = org_a_resp.json()["id"]
    assert org_a_resp.json()["role"] == "admin"

    org_b_resp = client.post(
        f"{settings.API_V1_STR}/organizations/",
        headers=headers_b,
        json={"name": "Org Beta", "slug": f"org-beta-{suffix}"},
    )
    assert org_b_resp.status_code == 201
    org_b_id = org_b_resp.json()["id"]

    # Cross-tenant read must return 404 (no existence leak)
    assert (
        client.get(
            f"{settings.API_V1_STR}/organizations/{org_b_id}",
            headers=headers_a,
        ).status_code
        == 404
    )

    # Create site in Org B
    site_b_resp = client.post(
        f"{settings.API_V1_STR}/organizations/{org_b_id}/sites",
        headers=headers_b,
        json={"name": "Beta Plant", "code": "BETA-1"},
    )
    assert site_b_resp.status_code == 201
    site_b_id = site_b_resp.json()["id"]

    # Cross-org relationship rejected: Org A department cannot reference Org B site
    bad_dept = client.post(
        f"{settings.API_V1_STR}/organizations/{org_a_id}/departments",
        headers=headers_a,
        json={"name": "Bad Dept", "code": "BAD", "site_id": site_b_id},
    )
    assert bad_dept.status_code == 400

    # Add auditor to Org A
    add_resp = client.post(
        f"{settings.API_V1_STR}/organizations/{org_a_id}/members",
        headers=headers_a,
        json={"email": auditor_user.email, "role": "auditor"},
    )
    assert add_resp.status_code == 201
    auditor_member_id = add_resp.json()["id"]

    # Auditor can read Org A & list members, but cannot escalate own role or edit org
    assert (
        client.get(
            f"{settings.API_V1_STR}/organizations/{org_a_id}",
            headers=headers_auditor,
        ).status_code
        == 200
    )
    assert (
        client.patch(
            f"{settings.API_V1_STR}/organizations/{org_a_id}/members/{auditor_member_id}",
            headers=headers_auditor,
            json={"role": "admin"},
        ).status_code
        == 403
    )
    assert (
        client.post(
            f"{settings.API_V1_STR}/organizations/{org_a_id}/sites",
            headers=headers_auditor,
            json={"name": "Denied Site", "code": "DENY"},
        ).status_code
        == 403
    )

    # Last active admin cannot be removed
    members_a = client.get(
        f"{settings.API_V1_STR}/organizations/{org_a_id}/members",
        headers=headers_a,
    ).json()["data"]
    admin_member = next(m for m in members_a if m["role"] == "admin")
    assert (
        client.delete(
            f"{settings.API_V1_STR}/organizations/{org_a_id}/members/{admin_member['id']}",
            headers=headers_a,
        ).status_code
        == 400
    )
