import uuid
from typing import Any

from fastapi import APIRouter, Depends, HTTPException, status
from sqlmodel import col, select

from app.api.deps import (
    CurrentUser,
    OrgContext,
    SessionDep,
    VerifiedOrgContext,
    require_org_roles,
)
from app.models import (
    Asset,
    AssetTransfer,
    Department,
    DepartmentCreate,
    DepartmentPublic,
    DepartmentsPublic,
    DepartmentUpdate,
    Message,
    Organization,
    OrganizationCreate,
    OrganizationMember,
    OrganizationMemberCreate,
    OrganizationMemberPublic,
    OrganizationMembersPublic,
    OrganizationMemberUpdate,
    OrganizationPublic,
    OrganizationRole,
    OrganizationsWithRolePublic,
    OrganizationUpdate,
    OrganizationWithRolePublic,
    Site,
    SiteCreate,
    SitePublic,
    SitesPublic,
    SiteUpdate,
    User,
    get_datetime_utc,
)
from app.services.organizations import (
    count_active_admins,
    validate_department_in_org,
    validate_site_in_org,
)

router = APIRouter(prefix="/organizations", tags=["organizations"])

AdminCtx = Depends(require_org_roles(OrganizationRole.admin))
AdminOrAssetManagerCtx = Depends(
    require_org_roles(OrganizationRole.admin, OrganizationRole.asset_manager)
)
MemberViewCtx = Depends(
    require_org_roles(
        OrganizationRole.admin,
        OrganizationRole.asset_manager,
        OrganizationRole.department_manager,
        OrganizationRole.auditor,
    )
)


# ---------------------------------------------------------------------------
# Organizations & Onboarding
# ---------------------------------------------------------------------------


@router.get("/", response_model=OrganizationsWithRolePublic)
def list_my_organizations(
    session: SessionDep,
    current_user: CurrentUser,
) -> Any:
    """List organizations where the authenticated user holds an active membership."""
    rows = session.exec(
        select(Organization, OrganizationMember)
        .join(
            OrganizationMember,
            OrganizationMember.organization_id == Organization.id,  # type: ignore[arg-type]
        )
        .where(
            OrganizationMember.user_id == current_user.id,
            OrganizationMember.is_active.is_(True),  # type: ignore[attr-defined]
            Organization.is_active.is_(True),  # type: ignore[attr-defined]
        )
        .order_by(Organization.name)
    ).all()

    data = [
        OrganizationWithRolePublic(
            id=org.id,
            name=org.name,
            slug=org.slug,
            description=org.description,
            is_active=org.is_active,
            created_by_user_id=org.created_by_user_id,
            created_at=org.created_at,
            updated_at=org.updated_at,
            role=OrganizationRole(member.role),
            department_id=member.department_id,
            membership_id=member.id,
        )
        for org, member in rows
    ]
    return OrganizationsWithRolePublic(data=data, count=len(data))


@router.post(
    "/",
    response_model=OrganizationWithRolePublic,
    status_code=status.HTTP_201_CREATED,
)
def create_organization(
    *,
    session: SessionDep,
    current_user: CurrentUser,
    org_in: OrganizationCreate,
) -> Any:
    """Onboard a new organization; creator is provisioned as Organization Admin."""
    existing = session.exec(
        select(Organization).where(Organization.slug == org_in.slug)
    ).first()
    if existing:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="An organization with this slug already exists",
        )

    now = get_datetime_utc()
    org = Organization(
        name=org_in.name.strip(),
        slug=org_in.slug.strip(),
        description=org_in.description.strip() if org_in.description else None,
        created_by_user_id=current_user.id,
        created_at=now,
        updated_at=now,
    )
    session.add(org)
    session.flush()

    member = OrganizationMember(
        organization_id=org.id,
        user_id=current_user.id,
        role=OrganizationRole.admin.value,
        is_active=True,
        created_at=now,
        updated_at=now,
    )
    session.add(member)
    session.commit()
    session.refresh(org)
    session.refresh(member)

    return OrganizationWithRolePublic(
        id=org.id,
        name=org.name,
        slug=org.slug,
        description=org.description,
        is_active=org.is_active,
        created_by_user_id=org.created_by_user_id,
        created_at=org.created_at,
        updated_at=org.updated_at,
        role=OrganizationRole.admin,
        department_id=member.department_id,
        membership_id=member.id,
    )


@router.get("/{org_id}", response_model=OrganizationWithRolePublic)
def get_organization(ctx: VerifiedOrgContext) -> Any:
    """Get details for an organization the caller belongs to."""
    org = ctx.organization
    return OrganizationWithRolePublic(
        id=org.id,
        name=org.name,
        slug=org.slug,
        description=org.description,
        is_active=org.is_active,
        created_by_user_id=org.created_by_user_id,
        created_at=org.created_at,
        updated_at=org.updated_at,
        role=ctx.role,
        department_id=ctx.membership.department_id,
        membership_id=ctx.membership.id,
    )


@router.patch("/{org_id}", response_model=OrganizationPublic)
def update_organization(
    *,
    session: SessionDep,
    org_in: OrganizationUpdate,
    ctx: OrgContext = AdminCtx,
) -> Any:
    """Update organization settings (Organization Admin only)."""
    org = ctx.organization
    update_data = org_in.model_dump(exclude_unset=True)
    if "name" in update_data and update_data["name"] is not None:
        update_data["name"] = update_data["name"].strip()
    if "description" in update_data and update_data["description"] is not None:
        update_data["description"] = update_data["description"].strip() or None
    org.sqlmodel_update(update_data)
    org.updated_at = get_datetime_utc()
    session.add(org)
    session.commit()
    session.refresh(org)
    return org


# ---------------------------------------------------------------------------
# Sites / Locations
# ---------------------------------------------------------------------------


@router.get("/{org_id}/sites", response_model=SitesPublic)
def list_sites(
    session: SessionDep,
    ctx: VerifiedOrgContext,
) -> Any:
    """List sites belonging to the verified organization."""
    sites = session.exec(
        select(Site)
        .where(Site.organization_id == ctx.organization.id)
        .order_by(Site.name)
    ).all()
    data = [SitePublic.model_validate(s) for s in sites]
    return SitesPublic(data=data, count=len(data))


@router.post(
    "/{org_id}/sites",
    response_model=SitePublic,
    status_code=status.HTTP_201_CREATED,
)
def create_site(
    *,
    session: SessionDep,
    site_in: SiteCreate,
    ctx: OrgContext = AdminOrAssetManagerCtx,
) -> Any:
    """Create a site within the verified organization (Admin or Asset Manager)."""
    code = site_in.code.strip().upper()
    existing = session.exec(
        select(Site).where(
            Site.organization_id == ctx.organization.id,
            Site.code == code,
        )
    ).first()
    if existing:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="A site with this code already exists in this organization",
        )

    now = get_datetime_utc()
    site = Site(
        organization_id=ctx.organization.id,
        name=site_in.name.strip(),
        code=code,
        address=site_in.address.strip() if site_in.address else None,
        created_at=now,
        updated_at=now,
    )
    session.add(site)
    session.commit()
    session.refresh(site)
    return site


@router.patch("/{org_id}/sites/{site_id}", response_model=SitePublic)
def update_site(
    *,
    site_id: uuid.UUID,
    session: SessionDep,
    site_in: SiteUpdate,
    ctx: OrgContext = AdminOrAssetManagerCtx,
) -> Any:
    """Update a site strictly within the verified organization."""
    site = session.exec(
        select(Site).where(
            Site.id == site_id,
            Site.organization_id == ctx.organization.id,
        )
    ).first()
    if not site:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND, detail="Site not found"
        )

    update_data = site_in.model_dump(exclude_unset=True)
    if "code" in update_data and update_data["code"] is not None:
        new_code = update_data["code"].strip().upper()
        conflict = session.exec(
            select(Site).where(
                Site.organization_id == ctx.organization.id,
                Site.code == new_code,
                Site.id != site.id,
            )
        ).first()
        if conflict:
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail="A site with this code already exists in this organization",
            )
        update_data["code"] = new_code
    if "name" in update_data and update_data["name"] is not None:
        update_data["name"] = update_data["name"].strip()

    site.sqlmodel_update(update_data)
    site.updated_at = get_datetime_utc()
    session.add(site)
    session.commit()
    session.refresh(site)
    return site


@router.delete("/{org_id}/sites/{site_id}", response_model=Message)
def delete_site(
    site_id: uuid.UUID,
    session: SessionDep,
    ctx: OrgContext = AdminOrAssetManagerCtx,
) -> Any:
    """Delete a site strictly within the verified organization."""
    site = session.exec(
        select(Site)
        .where(
            Site.id == site_id,
            Site.organization_id == ctx.organization.id,
        )
        .with_for_update()
    ).first()
    if not site:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND, detail="Site not found"
        )
    if (
        session.exec(
            select(col(Asset.id)).where(Asset.site_id == site.id).limit(1)
        ).first()
        is not None
        or session.exec(
            select(col(Department.id)).where(Department.site_id == site.id).limit(1)
        ).first()
        is not None
        or session.exec(
            select(col(AssetTransfer.id))
            .where(AssetTransfer.from_site_id == site.id)
            .limit(1)
        ).first()
        is not None
        or session.exec(
            select(col(AssetTransfer.id))
            .where(AssetTransfer.to_site_id == site.id)
            .limit(1)
        ).first()
        is not None
    ):
        raise HTTPException(
            409,
            "This site is still referenced. Move dependent records before deleting it.",
        )
    session.delete(site)
    session.commit()
    return Message(message="Site deleted")


# ---------------------------------------------------------------------------
# Departments
# ---------------------------------------------------------------------------


@router.get("/{org_id}/departments", response_model=DepartmentsPublic)
def list_departments(
    session: SessionDep,
    ctx: VerifiedOrgContext,
) -> Any:
    """List departments scoped to the organization (and own dept for scoped Dept Managers)."""
    query = select(Department).where(Department.organization_id == ctx.organization.id)
    if (
        ctx.role == OrganizationRole.department_manager
        and ctx.membership.department_id is not None
    ):
        query = query.where(Department.id == ctx.membership.department_id)

    departments = session.exec(query.order_by(Department.name)).all()
    data = [DepartmentPublic.model_validate(d) for d in departments]
    return DepartmentsPublic(data=data, count=len(data))


@router.post(
    "/{org_id}/departments",
    response_model=DepartmentPublic,
    status_code=status.HTTP_201_CREATED,
)
def create_department(
    *,
    session: SessionDep,
    dept_in: DepartmentCreate,
    ctx: OrgContext = AdminOrAssetManagerCtx,
) -> Any:
    """Create a department within the verified organization (validates site ownership)."""
    validate_site_in_org(session, ctx.organization.id, dept_in.site_id)

    code = dept_in.code.strip().upper()
    existing = session.exec(
        select(Department).where(
            Department.organization_id == ctx.organization.id,
            Department.code == code,
        )
    ).first()
    if existing:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="A department with this code already exists in this organization",
        )

    now = get_datetime_utc()
    dept = Department(
        organization_id=ctx.organization.id,
        site_id=dept_in.site_id,
        name=dept_in.name.strip(),
        code=code,
        created_at=now,
        updated_at=now,
    )
    session.add(dept)
    session.commit()
    session.refresh(dept)
    return dept


@router.patch("/{org_id}/departments/{department_id}", response_model=DepartmentPublic)
def update_department(
    *,
    department_id: uuid.UUID,
    session: SessionDep,
    dept_in: DepartmentUpdate,
    ctx: OrgContext = AdminOrAssetManagerCtx,
) -> Any:
    """Update a department strictly within the verified organization."""
    dept = session.exec(
        select(Department).where(
            Department.id == department_id,
            Department.organization_id == ctx.organization.id,
        )
    ).first()
    if not dept:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Department not found",
        )

    update_data = dept_in.model_dump(exclude_unset=True)
    if "site_id" in update_data:
        validate_site_in_org(session, ctx.organization.id, update_data["site_id"])
    if "code" in update_data and update_data["code"] is not None:
        new_code = update_data["code"].strip().upper()
        conflict = session.exec(
            select(Department).where(
                Department.organization_id == ctx.organization.id,
                Department.code == new_code,
                Department.id != dept.id,
            )
        ).first()
        if conflict:
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail="A department with this code already exists in this organization",
            )
        update_data["code"] = new_code
    if "name" in update_data and update_data["name"] is not None:
        update_data["name"] = update_data["name"].strip()

    dept.sqlmodel_update(update_data)
    dept.updated_at = get_datetime_utc()
    session.add(dept)
    session.commit()
    session.refresh(dept)
    return dept


@router.delete("/{org_id}/departments/{department_id}", response_model=Message)
def delete_department(
    department_id: uuid.UUID,
    session: SessionDep,
    ctx: OrgContext = AdminOrAssetManagerCtx,
) -> Any:
    """Delete a department strictly within the verified organization."""
    dept = session.exec(
        select(Department)
        .where(
            Department.id == department_id,
            Department.organization_id == ctx.organization.id,
        )
        .with_for_update()
    ).first()
    if not dept:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Department not found",
        )
    if (
        session.exec(
            select(col(Asset.id)).where(Asset.department_id == dept.id).limit(1)
        ).first()
        is not None
        or session.exec(
            select(col(OrganizationMember.id))
            .where(OrganizationMember.department_id == dept.id)
            .limit(1)
        ).first()
        is not None
        or session.exec(
            select(col(AssetTransfer.id))
            .where(AssetTransfer.from_department_id == dept.id)
            .limit(1)
        ).first()
        is not None
        or session.exec(
            select(col(AssetTransfer.id))
            .where(AssetTransfer.to_department_id == dept.id)
            .limit(1)
        ).first()
        is not None
    ):
        raise HTTPException(
            409,
            "This department is still referenced. Move dependent records before deleting it.",
        )
    session.delete(dept)
    session.commit()
    return Message(message="Department deleted")


# ---------------------------------------------------------------------------
# Memberships & Role Assignments
# ---------------------------------------------------------------------------


@router.get("/{org_id}/members", response_model=OrganizationMembersPublic)
def list_members(
    session: SessionDep,
    ctx: OrgContext = MemberViewCtx,
) -> Any:
    """List organization members (department managers see only their own department)."""
    query = (
        select(OrganizationMember, User)
        .join(User, User.id == OrganizationMember.user_id)  # type: ignore[arg-type]
        .where(OrganizationMember.organization_id == ctx.organization.id)
    )
    if (
        ctx.role == OrganizationRole.department_manager
        and ctx.membership.department_id is not None
    ):
        query = query.where(
            OrganizationMember.department_id == ctx.membership.department_id
        )

    rows = session.exec(query.order_by(User.email)).all()
    data = [
        OrganizationMemberPublic(
            id=member.id,
            organization_id=member.organization_id,
            user_id=member.user_id,
            email=user.email,
            full_name=user.full_name,
            role=OrganizationRole(member.role),
            department_id=member.department_id,
            is_active=member.is_active,
            created_at=member.created_at,
            updated_at=member.updated_at,
        )
        for member, user in rows
    ]
    return OrganizationMembersPublic(data=data, count=len(data))


@router.post(
    "/{org_id}/members",
    response_model=OrganizationMemberPublic,
    status_code=status.HTTP_201_CREATED,
)
def add_member(
    *,
    session: SessionDep,
    member_in: OrganizationMemberCreate,
    ctx: OrgContext = AdminCtx,
) -> Any:
    """Add an existing user to the organization with a validated role (Admin only)."""
    target_user = session.exec(
        select(User).where(User.email == member_in.email)
    ).first()
    if not target_user:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="No existing account found for this email address",
        )

    validate_department_in_org(session, ctx.organization.id, member_in.department_id)

    existing = session.exec(
        select(OrganizationMember).where(
            OrganizationMember.organization_id == ctx.organization.id,
            OrganizationMember.user_id == target_user.id,
        )
    ).first()
    if existing:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="This user is already a member of this organization",
        )

    now = get_datetime_utc()
    member = OrganizationMember(
        organization_id=ctx.organization.id,
        user_id=target_user.id,
        role=member_in.role.value,
        department_id=member_in.department_id,
        is_active=True,
        created_at=now,
        updated_at=now,
    )
    session.add(member)
    session.commit()
    session.refresh(member)

    return OrganizationMemberPublic(
        id=member.id,
        organization_id=member.organization_id,
        user_id=member.user_id,
        email=target_user.email,
        full_name=target_user.full_name,
        role=OrganizationRole(member.role),
        department_id=member.department_id,
        is_active=member.is_active,
        created_at=member.created_at,
        updated_at=member.updated_at,
    )


@router.patch("/{org_id}/members/{member_id}", response_model=OrganizationMemberPublic)
def update_member(
    *,
    member_id: uuid.UUID,
    session: SessionDep,
    member_in: OrganizationMemberUpdate,
    ctx: OrgContext = AdminCtx,
) -> Any:
    """Update member role, department, or active state (Admin only; protects last admin)."""
    # Serialize administrator checks across concurrent updates and removals.
    session.exec(
        select(Organization)
        .where(Organization.id == ctx.organization.id)
        .with_for_update()
    ).one()
    acting_admin = session.exec(
        select(OrganizationMember).where(
            OrganizationMember.organization_id == ctx.organization.id,
            OrganizationMember.user_id == ctx.membership.user_id,
            OrganizationMember.is_active == True,  # noqa: E712
            OrganizationMember.role == OrganizationRole.admin.value,
        )
    ).first()
    if acting_admin is None:
        raise HTTPException(403, "Organization Administrator access is required")
    member = session.exec(
        select(OrganizationMember).where(
            OrganizationMember.id == member_id,
            OrganizationMember.organization_id == ctx.organization.id,
        )
    ).first()
    if not member:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND, detail="Member not found"
        )

    update_data = member_in.model_dump(exclude_unset=True)
    if "department_id" in update_data:
        validate_department_in_org(
            session, ctx.organization.id, update_data["department_id"]
        )

    new_role = update_data.get("role", OrganizationRole(member.role))
    new_active = update_data.get("is_active", member.is_active)
    was_active_admin = member.role == OrganizationRole.admin.value and member.is_active
    stays_active_admin = new_role == OrganizationRole.admin and bool(new_active)

    if (
        was_active_admin
        and not stays_active_admin
        and count_active_admins(session, ctx.organization.id) <= 1
    ):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Cannot demote or deactivate the last active Organization Administrator",
        )

    if "role" in update_data and update_data["role"] is not None:
        update_data["role"] = update_data["role"].value

    member.sqlmodel_update(update_data)
    member.updated_at = get_datetime_utc()
    session.add(member)
    session.commit()
    session.refresh(member)

    user = session.get(User, member.user_id)
    assert user is not None

    return OrganizationMemberPublic(
        id=member.id,
        organization_id=member.organization_id,
        user_id=member.user_id,
        email=user.email,
        full_name=user.full_name,
        role=OrganizationRole(member.role),
        department_id=member.department_id,
        is_active=member.is_active,
        created_at=member.created_at,
        updated_at=member.updated_at,
    )


@router.delete("/{org_id}/members/{member_id}", response_model=Message)
def remove_member(
    member_id: uuid.UUID,
    session: SessionDep,
    ctx: OrgContext = AdminCtx,
) -> Any:
    """Remove a member from the organization (Admin only; protects last admin)."""
    # Serialize administrator checks across concurrent updates and removals.
    session.exec(
        select(Organization)
        .where(Organization.id == ctx.organization.id)
        .with_for_update()
    ).one()
    acting_admin = session.exec(
        select(OrganizationMember).where(
            OrganizationMember.organization_id == ctx.organization.id,
            OrganizationMember.user_id == ctx.membership.user_id,
            OrganizationMember.is_active == True,  # noqa: E712
            OrganizationMember.role == OrganizationRole.admin.value,
        )
    ).first()
    if acting_admin is None:
        raise HTTPException(403, "Organization Administrator access is required")
    member = session.exec(
        select(OrganizationMember).where(
            OrganizationMember.id == member_id,
            OrganizationMember.organization_id == ctx.organization.id,
        )
    ).first()
    if not member:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND, detail="Member not found"
        )

    if (
        member.role == OrganizationRole.admin.value
        and member.is_active
        and count_active_admins(session, ctx.organization.id) <= 1
    ):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Cannot remove the last active Organization Administrator",
        )

    session.delete(member)
    session.commit()
    return Message(message="Member removed")
