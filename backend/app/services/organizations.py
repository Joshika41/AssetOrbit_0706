"""Organization & Access Management business rules and isolation helpers."""

import uuid

from fastapi import HTTPException, status
from sqlmodel import Session, select

from app.models import (
    Department,
    OrganizationMember,
    OrganizationRole,
    Site,
)


def validate_site_in_org(
    session: Session,
    organization_id: uuid.UUID,
    site_id: uuid.UUID | None,
) -> Site | None:
    """Ensure a referenced site exists and belongs to the same organization."""
    if site_id is None:
        return None
    site = session.exec(
        select(Site).where(
            Site.id == site_id,
            Site.organization_id == organization_id,
        )
    ).first()
    if not site:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Site does not belong to this organization",
        )
    return site


def validate_department_in_org(
    session: Session,
    organization_id: uuid.UUID,
    department_id: uuid.UUID | None,
) -> Department | None:
    """Ensure a referenced department exists and belongs to the same organization."""
    if department_id is None:
        return None
    dept = session.exec(
        select(Department).where(
            Department.id == department_id,
            Department.organization_id == organization_id,
        )
    ).first()
    if not dept:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Department does not belong to this organization",
        )
    return dept


def count_active_admins(
    session: Session,
    organization_id: uuid.UUID,
) -> int:
    """Count active Organization Administrators for last-admin protection."""
    admins = session.exec(
        select(OrganizationMember).where(
            OrganizationMember.organization_id == organization_id,
            OrganizationMember.role == OrganizationRole.admin.value,
            OrganizationMember.is_active.is_(True),  # type: ignore[attr-defined]
        )
    ).all()
    return len(admins)
