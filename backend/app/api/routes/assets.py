import uuid
from typing import Any

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import asc, desc, func, or_
from sqlmodel import select

from app.api.deps import (
    OrgContext,
    SessionDep,
    VerifiedOrgContext,
    require_org_roles,
)
from app.models import (
    Asset,
    AssetCategoriesPublic,
    AssetCategory,
    AssetCategoryCreate,
    AssetCategoryPublic,
    AssetCreate,
    AssetCriticality,
    AssetEvent,
    AssetEventPublic,
    AssetEventsPublic,
    AssetEventType,
    AssetPublic,
    AssetsPublic,
    AssetStatus,
    AssetSummaryPublic,
    AssetUpdate,
    OrganizationRole,
    get_datetime_utc,
)
from app.services.assets import (
    record_asset_event,
    validate_category_in_org,
    validate_custodian_in_org,
)
from app.services.costs import validate_asset_currency
from app.services.lifecycle import (
    ensure_asset_can_retire,
    has_blocking_operational_issues,
)
from app.services.organizations import (
    validate_department_in_org,
    validate_site_in_org,
)

router = APIRouter(prefix="/organizations/{org_id}", tags=["assets"])

AdminOrAssetManagerCtx = Depends(
    require_org_roles(OrganizationRole.admin, OrganizationRole.asset_manager)
)


# ---------------------------------------------------------------------------
# Asset Categories
# ---------------------------------------------------------------------------


@router.get("/asset-categories", response_model=AssetCategoriesPublic)
def list_asset_categories(
    session: SessionDep,
    ctx: VerifiedOrgContext,
) -> Any:
    """List asset categories scoped to the verified organization."""
    cats = session.exec(
        select(AssetCategory)
        .where(AssetCategory.organization_id == ctx.organization.id)
        .order_by(AssetCategory.name)
    ).all()
    data = [AssetCategoryPublic.model_validate(c) for c in cats]
    return AssetCategoriesPublic(data=data, count=len(data))


@router.post(
    "/asset-categories",
    response_model=AssetCategoryPublic,
    status_code=status.HTTP_201_CREATED,
)
def create_asset_category(
    *,
    session: SessionDep,
    cat_in: AssetCategoryCreate,
    ctx: OrgContext = AdminOrAssetManagerCtx,
) -> Any:
    """Create an asset category within the verified organization."""
    name = cat_in.name.strip()
    code = cat_in.code.strip().upper()
    if not name or not code:
        raise HTTPException(422, "Category name and code are required")
    existing = session.exec(
        select(AssetCategory).where(
            AssetCategory.organization_id == ctx.organization.id,
            AssetCategory.code == code,
        )
    ).first()
    if existing:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="An asset category with this code already exists",
        )

    now = get_datetime_utc()
    cat = AssetCategory(
        organization_id=ctx.organization.id,
        name=name,
        code=code,
        description=cat_in.description.strip() if cat_in.description else None,
        created_at=now,
        updated_at=now,
    )
    session.add(cat)
    session.commit()
    session.refresh(cat)
    return cat


# ---------------------------------------------------------------------------
# Assets CRUD + Search / Filter / Archive
# ---------------------------------------------------------------------------


def _scoped_asset_base_query(ctx: VerifiedOrgContext) -> Any:
    query = select(Asset).where(Asset.organization_id == ctx.organization.id)
    if ctx.role == OrganizationRole.department_manager:
        if ctx.membership.department_id is None:
            raise HTTPException(404, "Department unavailable")
        query = query.where(
            Asset.department_id == ctx.membership.department_id
        )
    return query


@router.get("/assets", response_model=AssetsPublic)
def list_assets(
    session: SessionDep,
    ctx: VerifiedOrgContext,
    q: str | None = Query(default=None, max_length=120),
    category_id: uuid.UUID | None = None,
    site_id: uuid.UUID | None = None,
    department_id: uuid.UUID | None = None,
    criticality: AssetCriticality | None = None,
    status_filter: AssetStatus | None = Query(default=None, alias="status"),
    sort_by: str = Query(default="updated_at"),
    sort_dir: str = Query(default="desc"),
    skip: int = Query(default=0, ge=0),
    limit: int = Query(default=25, ge=1, le=200),
) -> Any:
    """List, search, filter, sort, and paginate organization-scoped assets."""
    base_query = _scoped_asset_base_query(ctx)

    # Real summary counts for the caller's permitted scope
    all_scoped = session.exec(base_query).all()
    summary = AssetSummaryPublic(
        total=len(all_scoped),
        active=sum(1 for a in all_scoped if a.status == AssetStatus.active.value),
        in_maintenance=sum(
            1 for a in all_scoped if a.status == AssetStatus.in_maintenance.value
        ),
        retired=sum(
            1 for a in all_scoped if a.status == AssetStatus.retired.value
        ),
        draft=sum(1 for a in all_scoped if a.status == AssetStatus.draft.value),
    )

    filtered = base_query
    if q and q.strip():
        term = f"%{q.strip()}%"
        filtered = filtered.where(
            or_(
                Asset.asset_code.ilike(term),  # type: ignore[attr-defined]
                Asset.name.ilike(term),  # type: ignore[attr-defined]
                Asset.manufacturer.ilike(term),  # type: ignore[union-attr]
                Asset.model.ilike(term),  # type: ignore[union-attr]
                Asset.serial_number.ilike(term),  # type: ignore[union-attr]
            )
        )
    if category_id is not None:
        filtered = filtered.where(Asset.category_id == category_id)
    if site_id is not None:
        filtered = filtered.where(Asset.site_id == site_id)
    if department_id is not None:
        filtered = filtered.where(Asset.department_id == department_id)
    if criticality is not None:
        filtered = filtered.where(Asset.criticality == criticality.value)
    if status_filter is not None:
        filtered = filtered.where(Asset.status == status_filter.value)

    count_stmt = select(func.count()).select_from(filtered.subquery())
    total_filtered = session.exec(count_stmt).one()

    sort_columns: dict[str, Any] = {
        "name": Asset.name,
        "asset_code": Asset.asset_code,
        "criticality": Asset.criticality,
        "status": Asset.status,
        "created_at": Asset.created_at,
        "updated_at": Asset.updated_at,
    }
    sort_col = sort_columns.get(sort_by, Asset.updated_at)
    order_fn = asc if sort_dir.lower() == "asc" else desc

    rows = session.exec(
        filtered.order_by(order_fn(sort_col)).offset(skip).limit(limit)
    ).all()
    data = [AssetPublic.model_validate(a) for a in rows]

    return AssetsPublic(data=data, count=total_filtered, summary=summary)


@router.post(
    "/assets",
    response_model=AssetPublic,
    status_code=status.HTTP_201_CREATED,
)
def create_asset(
    *,
    session: SessionDep,
    asset_in: AssetCreate,
    ctx: OrgContext = AdminOrAssetManagerCtx,
) -> Any:
    """Register a new asset and record its initial registration event."""
    code = asset_in.asset_code.strip().upper()
    existing = session.exec(
        select(Asset).where(
            Asset.organization_id == ctx.organization.id,
            Asset.asset_code == code,
        )
    ).first()
    if existing:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="An asset with this code already exists in this organization",
        )

    validate_category_in_org(session, ctx.organization.id, asset_in.category_id)
    validate_site_in_org(session, ctx.organization.id, asset_in.site_id)
    validate_department_in_org(
        session, ctx.organization.id, asset_in.department_id
    )
    validate_custodian_in_org(
        session, ctx.organization.id, asset_in.custodian_user_id
    )

    now = get_datetime_utc()
    asset = Asset(
        organization_id=ctx.organization.id,
        asset_code=code,
        name=asset_in.name.strip(),
        description=asset_in.description.strip()
        if asset_in.description
        else None,
        category_id=asset_in.category_id,
        manufacturer=asset_in.manufacturer.strip()
        if asset_in.manufacturer
        else None,
        model=asset_in.model.strip() if asset_in.model else None,
        serial_number=asset_in.serial_number.strip()
        if asset_in.serial_number
        else None,
        site_id=asset_in.site_id,
        department_id=asset_in.department_id,
        custodian_user_id=asset_in.custodian_user_id,
        acquisition_date=asset_in.acquisition_date,
        installation_date=asset_in.installation_date,
        purchase_cost=asset_in.purchase_cost,
        currency=validate_asset_currency(asset_in.currency),
        warranty_expiry=asset_in.warranty_expiry,
        criticality=asset_in.criticality.value,
        status=asset_in.status.value,
        photo_url=asset_in.photo_url.strip() if asset_in.photo_url else None,
        created_by_user_id=ctx.user.id,
        created_at=now,
        updated_at=now,
    )
    session.add(asset)
    session.flush()

    record_asset_event(
        session,
        organization_id=ctx.organization.id,
        asset_id=asset.id,
        actor_user_id=ctx.user.id,
        event_type=AssetEventType.registered,
        summary=f"Asset {asset.asset_code} ({asset.name}) registered",
    )

    session.commit()
    session.refresh(asset)
    return asset


def _get_scoped_asset_or_404(
    session: SessionDep,
    ctx: VerifiedOrgContext,
    asset_id: uuid.UUID,
    *,
    lock: bool = False,
) -> Asset:
    query = _scoped_asset_base_query(ctx).where(Asset.id == asset_id)
    asset: Asset | None = session.exec(query.with_for_update() if lock else query).first()
    if not asset:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND, detail="Asset not found"
        )
    return asset


@router.get("/assets/{asset_id}", response_model=AssetPublic)
def get_asset(
    asset_id: uuid.UUID,
    session: SessionDep,
    ctx: VerifiedOrgContext,
) -> Any:
    """Retrieve a single asset passport strictly within the verified organization."""
    return _get_scoped_asset_or_404(session, ctx, asset_id)


@router.patch("/assets/{asset_id}", response_model=AssetPublic)
def update_asset(
    *,
    asset_id: uuid.UUID,
    session: SessionDep,
    asset_in: AssetUpdate,
    ctx: OrgContext = AdminOrAssetManagerCtx,
) -> Any:
    """Update an asset within the verified organization and record an update event."""
    asset = _get_scoped_asset_or_404(session, ctx, asset_id, lock=True)
    if asset_in.expected_updated_at != asset.updated_at:
        raise HTTPException(
            409,
            "This asset was changed after you opened it. Copy any unsaved edits, then reopen the latest record.",
        )
    update_data = asset_in.model_dump(
        exclude_unset=True, exclude={"expected_updated_at"}
    )

    if "asset_code" in update_data and update_data["asset_code"] is not None:
        new_code = update_data["asset_code"].strip().upper()
        conflict = session.exec(
            select(Asset).where(
                Asset.organization_id == ctx.organization.id,
                Asset.asset_code == new_code,
                Asset.id != asset.id,
            )
        ).first()
        if conflict:
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail="An asset with this code already exists in this organization",
            )
        update_data["asset_code"] = new_code

    if "category_id" in update_data:
        validate_category_in_org(
            session, ctx.organization.id, update_data["category_id"]
        )
    if "site_id" in update_data:
        validate_site_in_org(
            session, ctx.organization.id, update_data["site_id"]
        )
    if "department_id" in update_data:
        validate_department_in_org(
            session, ctx.organization.id, update_data["department_id"]
        )
    if "custodian_user_id" in update_data:
        validate_custodian_in_org(
            session, ctx.organization.id, update_data["custodian_user_id"]
        )

    if "criticality" in update_data and update_data["criticality"] is not None:
        update_data["criticality"] = update_data["criticality"].value
    if "status" in update_data and update_data["status"] is not None:
        if (
            update_data["status"] == AssetStatus.retired
            and asset.status != AssetStatus.retired.value
        ):
            ensure_asset_can_retire(session, asset)
        if (
            asset.status == AssetStatus.retired.value
            and update_data["status"] != AssetStatus.retired
        ):
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Retired assets cannot be returned to active operational workflows",
            )
        if update_data[
            "status"
        ] == AssetStatus.active and has_blocking_operational_issues(
            session, ctx.organization.id, asset.id
        ):
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Cannot set asset to active while unresolved work orders or unlinked failed inspections exist",
            )
        update_data["status"] = update_data["status"].value
    requested_currency = update_data.pop("currency", None)
    if (
        requested_currency is not None
        and requested_currency.strip().upper() != asset.currency.upper()
    ):
        raise HTTPException(409, "Asset currency is fixed at registration to preserve financial history.")

    asset.sqlmodel_update(update_data)
    asset.updated_at = get_datetime_utc()
    session.add(asset)

    changed_fields = ", ".join(sorted(update_data.keys())) or "details"
    record_asset_event(
        session,
        organization_id=ctx.organization.id,
        asset_id=asset.id,
        actor_user_id=ctx.user.id,
        event_type=AssetEventType.updated,
        summary=f"Updated {changed_fields}",
    )

    session.commit()
    session.refresh(asset)
    return asset


@router.post("/assets/{asset_id}/archive", response_model=AssetPublic)
def archive_asset(
    asset_id: uuid.UUID,
    session: SessionDep,
    ctx: OrgContext = AdminOrAssetManagerCtx,
) -> Any:
    """Archive (retire) an asset without deleting its lifecycle history."""
    asset = _get_scoped_asset_or_404(session, ctx, asset_id, lock=True)
    if asset.status == AssetStatus.retired.value:
        return asset
    ensure_asset_can_retire(session, asset)

    asset.status = AssetStatus.retired.value
    asset.updated_at = get_datetime_utc()
    session.add(asset)

    record_asset_event(
        session,
        organization_id=ctx.organization.id,
        asset_id=asset.id,
        actor_user_id=ctx.user.id,
        event_type=AssetEventType.archived,
        summary=f"Asset {asset.asset_code} archived (retired)",
    )

    session.commit()
    session.refresh(asset)
    return asset


@router.get("/assets/{asset_id}/events", response_model=AssetEventsPublic)
def list_asset_events(
    asset_id: uuid.UUID,
    session: SessionDep,
    ctx: VerifiedOrgContext,
) -> Any:
    """List traceable lifecycle events for a permitted asset."""
    _get_scoped_asset_or_404(session, ctx, asset_id)
    events = session.exec(
        select(AssetEvent)
        .where(
            AssetEvent.organization_id == ctx.organization.id,
            AssetEvent.asset_id == asset_id,
        )
        .order_by(AssetEvent.created_at.asc())  # type: ignore[attr-defined]
    ).all()
    data = [AssetEventPublic.model_validate(e) for e in events]
    return AssetEventsPublic(data=data, count=len(data))
