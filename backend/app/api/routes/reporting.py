"""Reporting, PDF/CSV Export, Audit Centre, and OrbitBrief API routes (Phase 7)."""

import uuid
from datetime import datetime
from typing import Annotated, Literal

from fastapi import APIRouter, Depends, HTTPException, Query
from fastapi.responses import Response
from pydantic import BaseModel
from sqlmodel import col, select

from app.api.deps import OrgContext, SessionDep, require_org_roles
from app.models import Asset, AssetEvent, OrganizationRole, User
from app.services.orbit_brief import OrbitBriefPublic, generate_orbit_brief
from app.services.reporting import (
    REPORT_TYPES,
    ReportPayload,
    export_report_csv,
    export_report_pdf,
    generate_report,
)

router = APIRouter(tags=["reporting"])

_REPORT_ROLES = (
    OrganizationRole.admin,
    OrganizationRole.asset_manager,
    OrganizationRole.department_manager,
    OrganizationRole.auditor,
)
_BRIEF_ROLES = (
    OrganizationRole.admin,
    OrganizationRole.asset_manager,
    OrganizationRole.department_manager,
    OrganizationRole.technician,
    OrganizationRole.auditor,
)


def _report_department(ctx: OrgContext, requested: uuid.UUID | None) -> uuid.UUID | None:
    if ctx.role != OrganizationRole.department_manager:
        return requested
    if ctx.membership.department_id is None:
        raise HTTPException(404, "Department unavailable")
    return ctx.membership.department_id


class AuditEventItemPublic(BaseModel):
    id: uuid.UUID
    organization_id: uuid.UUID
    asset_id: uuid.UUID
    asset_code: str | None
    event_type: str
    summary: str
    actor_user_id: uuid.UUID | None
    actor_email: str | None
    created_at: datetime


class AuditCentrePublic(BaseModel):
    total: int
    items: list[AuditEventItemPublic]


@router.get(
    "/organizations/{org_id}/reports/{report_type}",
    response_model=ReportPayload,
)
def get_organization_report(
    session: SessionDep,
    org_ctx: Annotated[OrgContext, Depends(require_org_roles(*_REPORT_ROLES))],
    report_type: str,
    site_id: uuid.UUID | None = None,
    department_id: uuid.UUID | None = None,
    asset_id: uuid.UUID | None = None,
    status: str | None = None,
    date_from: datetime | None = None,
    date_to: datetime | None = None,
) -> ReportPayload:
    if report_type not in REPORT_TYPES:
        raise HTTPException(status_code=404, detail="Unknown report type")
    effective_dept = _report_department(org_ctx, department_id)
    return generate_report(
        session,
        org_ctx.organization,
        report_type,
        department_id=effective_dept,
        site_id=site_id,
        asset_id=asset_id,
        status=status,
        date_from=date_from,
        date_to=date_to,
    )


@router.get("/organizations/{org_id}/reports/{report_type}/export")
def export_organization_report(
    session: SessionDep,
    org_ctx: Annotated[OrgContext, Depends(require_org_roles(*_REPORT_ROLES))],
    report_type: str,
    format: Literal["csv", "pdf"] = Query(default="csv"),
    site_id: uuid.UUID | None = None,
    department_id: uuid.UUID | None = None,
    asset_id: uuid.UUID | None = None,
    status: str | None = None,
    date_from: datetime | None = None,
    date_to: datetime | None = None,
) -> Response:
    if report_type not in REPORT_TYPES:
        raise HTTPException(status_code=404, detail="Unknown report type")
    effective_dept = _report_department(org_ctx, department_id)
    report = generate_report(
        session,
        org_ctx.organization,
        report_type,
        department_id=effective_dept,
        site_id=site_id,
        asset_id=asset_id,
        status=status,
        date_from=date_from,
        date_to=date_to,
    )
    if format == "pdf":
        data = export_report_pdf(report)
        return Response(
            content=data,
            media_type="application/pdf",
            headers={
                "Content-Disposition": f'attachment; filename="{report_type}.pdf"'
            },
        )
    data = export_report_csv(report)
    return Response(
        content=data,
        media_type="text/csv; charset=utf-8",
        headers={"Content-Disposition": f'attachment; filename="{report_type}.csv"'},
    )


@router.get(
    "/organizations/{org_id}/audit",
    response_model=AuditCentrePublic,
)
def list_organization_audit_events(
    session: SessionDep,
    org_ctx: Annotated[OrgContext, Depends(require_org_roles(*_REPORT_ROLES))],
    q: str | None = None,
    event_type: str | None = None,
    limit: int = Query(default=100, ge=1, le=500),
) -> AuditCentrePublic:
    stmt = select(AssetEvent).where(
        AssetEvent.organization_id == org_ctx.organization.id
    )
    if event_type:
        stmt = stmt.where(AssetEvent.event_type == event_type)
    if q:
        stmt = stmt.where(col(AssetEvent.summary).ilike(f"%{q}%"))
    events = list(
        session.exec(stmt.order_by(col(AssetEvent.created_at).desc()).limit(limit)).all()
    )

    asset_ids = {e.asset_id for e in events}
    assets_map: dict[uuid.UUID, Asset] = {}
    if asset_ids:
        for a in session.exec(select(Asset).where(col(Asset.id).in_(asset_ids))).all():
            assets_map[a.id] = a

    actor_ids = {e.actor_user_id for e in events if e.actor_user_id is not None}
    users_map: dict[uuid.UUID, str] = {}
    if actor_ids:
        for u in session.exec(select(User).where(col(User.id).in_(actor_ids))).all():
            users_map[u.id] = u.email

    items: list[AuditEventItemPublic] = []
    for ev in events:
        asset = assets_map.get(ev.asset_id)
        if (
            org_ctx.role == OrganizationRole.department_manager
            and org_ctx.membership.department_id is not None
            and asset is not None
            and asset.department_id != org_ctx.membership.department_id
        ):
            continue
        items.append(
            AuditEventItemPublic(
                id=ev.id,
                organization_id=ev.organization_id,
                asset_id=ev.asset_id,
                asset_code=asset.asset_code if asset else None,
                event_type=ev.event_type,
                summary=ev.summary,
                actor_user_id=ev.actor_user_id,
                actor_email=users_map.get(ev.actor_user_id)
                if ev.actor_user_id
                else None,
                created_at=ev.created_at,
            )
        )
    return AuditCentrePublic(total=len(items), items=items)


@router.post(
    "/organizations/{org_id}/assets/{asset_id}/orbit-brief",
    response_model=OrbitBriefPublic,
)
def create_asset_orbit_brief(
    session: SessionDep,
    org_ctx: Annotated[OrgContext, Depends(require_org_roles(*_BRIEF_ROLES))],
    asset_id: uuid.UUID,
) -> OrbitBriefPublic:
    asset = session.get(Asset, asset_id)
    if not asset or asset.organization_id != org_ctx.organization.id:
        raise HTTPException(status_code=404, detail="Asset not found")
    if (
        org_ctx.role == OrganizationRole.department_manager
        and (org_ctx.membership.department_id is None
             or asset.department_id != org_ctx.membership.department_id)
    ):
        raise HTTPException(status_code=403, detail="Asset outside your department scope")
    try:
        include_costs = org_ctx.role != OrganizationRole.technician
        return generate_orbit_brief(
            session, org_ctx.organization, asset, include_costs=include_costs
        )
    except PermissionError as exc:
        raise HTTPException(status_code=403, detail=str(exc)) from exc
