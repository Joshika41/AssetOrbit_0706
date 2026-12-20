"""Idempotent development & demonstration data seeder for AssetOrbit.

Run with:
    uv run --directory backend python -m app.seed_demo

Creates identifiable synthetic demo organizations, sites, departments, and
memberships in PostgreSQL without modifying or deleting existing records.
"""

import logging
from typing import TypedDict

from sqlmodel import Session, select

from app.core.config import settings
from app.core.db import engine
from app.core.security import get_password_hash
from app.models import (
    Department,
    Organization,
    OrganizationMember,
    OrganizationRole,
    Site,
    User,
    get_datetime_utc,
)
from app.seed_demo_assets import (
    MERIDIAN_ASSETS,
    NORTHSTAR_ASSETS,
    seed_org_assets,
)
from app.seed_demo_compliance import seed_org_compliance
from app.seed_demo_lifecycle import seed_org_lifecycle

logging.basicConfig(level=logging.INFO)
logger = logging.getLogger(__name__)

DEMO_USER_PASSWORD = "DemoUser123!"


class _SiteSpec(TypedDict):
    name: str
    code: str
    address: str | None


class _DeptSpec(TypedDict):
    name: str
    code: str
    site_code: str


class _OrgSpec(TypedDict):
    name: str
    slug: str
    description: str
    sites: list[_SiteSpec]
    departments: list[_DeptSpec]


class _TeamSpec(TypedDict):
    email: str
    full_name: str
    role: OrganizationRole
    dept_code: str | None


DEMO_ORGS: list[_OrgSpec] = [
    {
        "name": "Northstar Facilities",
        "slug": "northstar-facilities",
        "description": "Demo manufacturing & facilities operations workspace",
        "sites": [
            {
                "name": "Plant A",
                "code": "PLT-A",
                "address": "100 Industrial Pkwy",
            },
            {
                "name": "Fab Building B",
                "code": "FAB-B",
                "address": "240 Precision Way",
            },
        ],
        "departments": [
            {
                "name": "Manufacturing Operations",
                "code": "MFG",
                "site_code": "FAB-B",
            },
            {
                "name": "Facilities & Utilities",
                "code": "FAC",
                "site_code": "PLT-A",
            },
        ],
    },
    {
        "name": "Meridian Campus",
        "slug": "meridian-campus",
        "description": "Demo multi-building institutional & lab workspace",
        "sites": [
            {
                "name": "North Science Wing",
                "code": "NSW-1",
                "address": "12 University Ave",
            },
        ],
        "departments": [
            {
                "name": "Metrology Lab",
                "code": "MET",
                "site_code": "NSW-1",
            },
        ],
    },
]

DEMO_TEAM: list[_TeamSpec] = [
    {
        "email": "maya.patel@assetorbit.demo",
        "full_name": "Maya Patel",
        "role": OrganizationRole.asset_manager,
        "dept_code": None,
    },
    {
        "email": "liam.okafor@assetorbit.demo",
        "full_name": "Liam Okafor",
        "role": OrganizationRole.department_manager,
        "dept_code": "MFG",
    },
    {
        "email": "elena.rostova@assetorbit.demo",
        "full_name": "Elena Rostova",
        "role": OrganizationRole.technician,
        "dept_code": "FAC",
    },
    {
        "email": "marcus.chen@assetorbit.demo",
        "full_name": "Marcus Chen",
        "role": OrganizationRole.auditor,
        "dept_code": None,
    },
]


def _get_or_create_demo_user(
    session: Session, email: str, full_name: str
) -> User:
    user = session.exec(select(User).where(User.email == email)).first()
    if user:
        return user
    user = User(
        email=email,
        full_name=full_name,
        hashed_password=get_password_hash(DEMO_USER_PASSWORD),
        is_active=True,
        is_superuser=False,
    )
    session.add(user)
    session.flush()
    return user


def seed_demo_data(session: Session) -> None:
    """Idempotently seed synthetic demo organizations, sites, departments, and members."""
    owner = session.exec(
        select(User).where(User.email == settings.FIRST_SUPERUSER)
    ).first()
    if not owner:
        logger.warning(
            "FIRST_SUPERUSER (%s) not found; skipping demo seed.",
            settings.FIRST_SUPERUSER,
        )
        return

    now = get_datetime_utc()

    for org_spec in DEMO_ORGS:
        org = session.exec(
            select(Organization).where(Organization.slug == org_spec["slug"])
        ).first()
        if not org:
            org = Organization(
                name=org_spec["name"],
                slug=org_spec["slug"],
                description=org_spec["description"],
                created_by_user_id=owner.id,
                created_at=now,
                updated_at=now,
            )
            session.add(org)
            session.flush()
            logger.info("Created demo organization: %s", org.slug)

        owner_member = session.exec(
            select(OrganizationMember).where(
                OrganizationMember.organization_id == org.id,
                OrganizationMember.user_id == owner.id,
            )
        ).first()
        if not owner_member:
            session.add(
                OrganizationMember(
                    organization_id=org.id,
                    user_id=owner.id,
                    role=OrganizationRole.admin.value,
                    is_active=True,
                    created_at=now,
                    updated_at=now,
                )
            )

        site_by_code: dict[str, Site] = {}
        for site_spec in org_spec["sites"]:
            site = session.exec(
                select(Site).where(
                    Site.organization_id == org.id,
                    Site.code == site_spec["code"],
                )
            ).first()
            if not site:
                site = Site(
                    organization_id=org.id,
                    name=site_spec["name"],
                    code=site_spec["code"],
                    address=site_spec["address"],
                    created_at=now,
                    updated_at=now,
                )
                session.add(site)
                session.flush()
            site_by_code[site.code] = site

        dept_by_code: dict[str, Department] = {}
        for dept_spec in org_spec["departments"]:
            dept = session.exec(
                select(Department).where(
                    Department.organization_id == org.id,
                    Department.code == dept_spec["code"],
                )
            ).first()
            if not dept:
                linked_site = site_by_code.get(dept_spec["site_code"])
                dept = Department(
                    organization_id=org.id,
                    site_id=linked_site.id if linked_site else None,
                    name=dept_spec["name"],
                    code=dept_spec["code"],
                    created_at=now,
                    updated_at=now,
                )
                session.add(dept)
                session.flush()
            dept_by_code[dept.code] = dept

        if org.slug == "northstar-facilities":
            for member_spec in DEMO_TEAM:
                demo_user = _get_or_create_demo_user(
                    session,
                    member_spec["email"],
                    member_spec["full_name"],
                )
                existing_member = session.exec(
                    select(OrganizationMember).where(
                        OrganizationMember.organization_id == org.id,
                        OrganizationMember.user_id == demo_user.id,
                    )
                ).first()
                if not existing_member:
                    dept = (
                        dept_by_code.get(member_spec["dept_code"])
                        if member_spec["dept_code"]
                        else None
                    )
                    session.add(
                        OrganizationMember(
                            organization_id=org.id,
                            user_id=demo_user.id,
                            role=member_spec["role"].value,
                            department_id=dept.id if dept else None,
                            is_active=True,
                            created_at=now,
                            updated_at=now,
                        )
                    )

        if org.slug == "northstar-facilities":
            created_n = seed_org_assets(session, org, owner, NORTHSTAR_ASSETS)
            logger.info("Seeded %s demo assets in %s", created_n, org.slug)
            seed_org_lifecycle(session, org, owner)
            seed_org_compliance(session, org, owner)
        elif org.slug == "meridian-campus":
            created_m = seed_org_assets(session, org, owner, MERIDIAN_ASSETS)
            logger.info("Seeded %s demo assets in %s", created_m, org.slug)
            seed_org_lifecycle(session, org, owner)
            seed_org_compliance(session, org, owner)

    session.commit()
    logger.info("Demo seed complete (idempotent).")


if __name__ == "__main__":
    with Session(engine) as session:
        seed_demo_data(session)
