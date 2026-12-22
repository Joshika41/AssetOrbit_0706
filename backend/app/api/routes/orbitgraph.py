from datetime import datetime
from typing import Annotated, Literal
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, ConfigDict, Field
from sqlalchemy.exc import IntegrityError
from sqlmodel import col, select

from app.api.deps import OrgContext, SessionDep, VerifiedOrgContext, require_org_roles
from app.models import Asset, AssetDependency, OrganizationRole
from app.services.orbitgraph import Reach, explore

router = APIRouter(prefix="/organizations/{org_id}/dependencies", tags=["orbitgraph"])
Writer = Annotated[
    OrgContext,
    Depends(require_org_roles(OrganizationRole.admin, OrganizationRole.asset_manager)),
]


class DependencyInput(BaseModel):
    model_config = ConfigDict(str_strip_whitespace=True, extra="forbid")
    source_id: UUID
    target_id: UUID
    kind: Literal["Power", "Cooling", "Air", "Water", "Control", "Mechanical", "Other"]
    description: str = Field(min_length=1, max_length=500)
    evidence: str | None = Field(default=None, max_length=200)


class DependencyPublic(DependencyInput):
    id: UUID
    synthetic: bool
    created_by: UUID | None
    created_at: datetime


class Equipment(BaseModel):
    id: UUID
    asset_code: str
    name: str


class Graph(BaseModel):
    assets: list[Equipment]
    edges: list[DependencyPublic]
    focus_id: UUID | None
    upstream: Reach
    downstream: Reach


@router.get("")
def read_graph(
    session: SessionDep, ctx: VerifiedOrgContext, asset_id: UUID | None = None
) -> Graph:
    org = ctx.organization.id
    query = select(Asset.id, Asset.asset_code, Asset.name).where(
        Asset.organization_id == org
    )
    if ctx.role == OrganizationRole.department_manager:
        if ctx.membership.department_id is None:
            raise HTTPException(404, "Department unavailable")
        query = query.where(Asset.department_id == ctx.membership.department_id)
    assets = [
        Equipment(id=i, asset_code=c, name=n)
        for i, c, n in session.exec(query.order_by(col(Asset.asset_code)))
    ]
    visible = {a.id for a in assets}
    if asset_id is not None and asset_id not in visible:
        raise HTTPException(404, "Asset not found")
    edges = [
        e
        for e in session.exec(
            select(AssetDependency)
            .where(AssetDependency.organization_id == org)
            .order_by(col(AssetDependency.id))
        )
        if e.source_id in visible and e.target_id in visible
    ]
    if asset_id is None and assets:
        sources = {e.source_id for e in edges}
        asset_id = next((a.id for a in assets if a.id in sources), assets[0].id)
    empty = Reach(steps=[], cycle=False)
    return Graph(
        assets=assets,
        edges=[DependencyPublic.model_validate(e, from_attributes=True) for e in edges],
        focus_id=asset_id,
        upstream=explore(asset_id, edges, upstream=True) if asset_id else empty,
        downstream=explore(asset_id, edges, upstream=False) if asset_id else empty,
    )


def find_edge(session: SessionDep, ctx: OrgContext, edge_id: UUID) -> AssetDependency:
    edge = session.get(AssetDependency, edge_id)
    if not edge or edge.organization_id != ctx.organization.id:
        raise HTTPException(404, "Relationship not found")
    return edge


def save(
    session: SessionDep, ctx: OrgContext, data: DependencyInput, edge: AssetDependency
) -> DependencyPublic:
    if data.source_id == data.target_id:
        raise HTTPException(422, "Choose two different assets")
    ids = session.exec(
        select(Asset.id).where(
            Asset.organization_id == ctx.organization.id,
            col(Asset.id).in_([data.source_id, data.target_id]),
        )
    ).all()
    if len(ids) != 2:
        raise HTTPException(404, "Asset not found")
    edge.sqlmodel_update(data.model_dump())
    session.add(edge)
    try:
        session.commit()
    except IntegrityError as exc:
        session.rollback()
        if (
            getattr(getattr(exc.orig, "diag", None), "constraint_name", None)
            == "uq_dependency_pair"
        ):
            raise HTTPException(409, "This direction is already recorded") from exc
        raise
    session.refresh(edge)
    return DependencyPublic.model_validate(edge, from_attributes=True)


@router.post("", status_code=201)
def add_dependency(
    session: SessionDep, ctx: Writer, data: DependencyInput
) -> DependencyPublic:
    return save(
        session,
        ctx,
        data,
        AssetDependency(
            organization_id=ctx.organization.id,
            created_by=ctx.user.id,
            **data.model_dump(),
        ),
    )


@router.put("/{edge_id}")
def edit_dependency(
    session: SessionDep, ctx: Writer, edge_id: UUID, data: DependencyInput
) -> DependencyPublic:
    return save(session, ctx, data, find_edge(session, ctx, edge_id))


@router.delete("/{edge_id}", status_code=204)
def remove_dependency(session: SessionDep, ctx: Writer, edge_id: UUID) -> None:
    session.delete(find_edge(session, ctx, edge_id))
    session.commit()
