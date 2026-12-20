"""Non-mutating unit tests for Organization & Access Management schemas and RBAC guards."""

import uuid
from unittest.mock import MagicMock

import pytest
from fastapi import HTTPException
from pydantic import ValidationError

from app.api.deps import OrgContext, get_verified_org_context, require_org_roles
from app.models import (
    Organization,
    OrganizationCreate,
    OrganizationMember,
    OrganizationRole,
    User,
    UserRegister,
    get_datetime_utc,
)


def _make_user(is_superuser: bool = False) -> User:
    return User(
        id=uuid.uuid4(),
        email="member@example.com",
        hashed_password="hashed-value-not-real",
        is_active=True,
        is_superuser=is_superuser,
    )


def _make_org(owner_id: uuid.UUID, is_active: bool = True) -> Organization:
    now = get_datetime_utc()
    return Organization(
        id=uuid.uuid4(),
        name="Test Org",
        slug="test-org",
        is_active=is_active,
        created_by_user_id=owner_id,
        created_at=now,
        updated_at=now,
    )


def _make_ctx(role: OrganizationRole) -> OrgContext:
    user = _make_user()
    org = _make_org(user.id)
    now = get_datetime_utc()
    membership = OrganizationMember(
        id=uuid.uuid4(),
        organization_id=org.id,
        user_id=user.id,
        role=role.value,
        is_active=True,
        created_at=now,
        updated_at=now,
    )
    return OrgContext(
        organization=org, membership=membership, role=role, user=user
    )


def test_organization_slug_validation_accepts_kebab_case() -> None:
    org = OrganizationCreate(name="Northstar Ops", slug="northstar-ops-01")
    assert org.slug == "northstar-ops-01"


@pytest.mark.parametrize(
    "bad_slug",
    ["UpperCase", "has space", "-leading", "trailing-", "a__b", "x"],
)
def test_organization_slug_validation_rejects_invalid_slugs(
    bad_slug: str,
) -> None:
    with pytest.raises(ValidationError):
        OrganizationCreate(name="Invalid Org", slug=bad_slug)


def test_ordinary_signup_schema_cannot_grant_superuser() -> None:
    # Verify UserRegister does not declare privilege fields
    assert "is_superuser" not in UserRegister.model_fields
    assert "role" not in UserRegister.model_fields


def test_require_org_roles_allows_authorized_role() -> None:
    checker = require_org_roles(
        OrganizationRole.admin, OrganizationRole.asset_manager
    )
    ctx = _make_ctx(OrganizationRole.asset_manager)
    assert checker(ctx) is ctx


@pytest.mark.parametrize(
    "denied_role",
    [
        OrganizationRole.technician,
        OrganizationRole.department_manager,
        OrganizationRole.auditor,
    ],
)
def test_require_org_roles_blocks_unauthorized_roles(
    denied_role: OrganizationRole,
) -> None:
    checker = require_org_roles(
        OrganizationRole.admin, OrganizationRole.asset_manager
    )
    with pytest.raises(HTTPException) as exc:
        checker(_make_ctx(denied_role))
    assert exc.value.status_code == 403


def test_verified_org_context_returns_404_when_org_missing() -> None:
    session = MagicMock()
    session.get.return_value = None
    user = _make_user()

    with pytest.raises(HTTPException) as exc:
        get_verified_org_context(uuid.uuid4(), session, user)
    assert exc.value.status_code == 404


def test_verified_org_context_returns_404_when_user_not_member() -> None:
    user = _make_user()
    org = _make_org(uuid.uuid4())

    session = MagicMock()
    session.get.return_value = org
    session.exec.return_value.first.return_value = None

    with pytest.raises(HTTPException) as exc:
        get_verified_org_context(org.id, session, user)
    assert exc.value.status_code == 404
