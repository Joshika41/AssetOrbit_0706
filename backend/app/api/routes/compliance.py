import re
import uuid
from datetime import datetime
from typing import Annotated, Any
from urllib.parse import quote

from fastapi import (
    APIRouter,
    Depends,
    File,
    Form,
    HTTPException,
    Response,
    UploadFile,
    status,
)
from sqlmodel import select

from app.api.deps import (
    OrgContext,
    SessionDep,
    VerifiedOrgContext,
    require_org_roles,
)
from app.models import (
    Asset,
    AssetDocument,
    AssetDocumentPublic,
    AssetDocumentsPublic,
    AssetEventType,
    ComplianceEvaluationItem,
    ComplianceOverviewPublic,
    ComplianceRequirement,
    ComplianceRequirementCreate,
    ComplianceRequirementPublic,
    ComplianceRequirementsPublic,
    ComplianceState,
    ComplianceSummaryPublic,
    DocumentVerificationStatus,
    DocumentVerifyRequest,
    DocumentVersion,
    DocumentVersionPublic,
    OrganizationRole,
    RequirementType,
    get_datetime_utc,
)
from app.services.assets import record_asset_event, validate_category_in_org
from app.services.compliance import (
    evaluate_document_state,
    evaluate_requirement_state,
)
from app.services.storage import (
    ALLOWED_DOC_MIMES,
    ALLOWED_PHOTO_MIMES,
    MAX_UPLOAD_BYTES,
    build_org_storage_key,
    delete_private_bytes,
    download_private_bytes,
    upload_private_bytes,
    validate_file_content,
)

router = APIRouter(prefix="/organizations/{org_id}", tags=["compliance"])

AdminOrAssetManagerCtx = Depends(
    require_org_roles(OrganizationRole.admin, OrganizationRole.asset_manager)
)
UploadEvidenceCtx = Depends(
    require_org_roles(
        OrganizationRole.admin,
        OrganizationRole.asset_manager,
        OrganizationRole.technician,
        OrganizationRole.department_manager,
    )
)


def _get_scoped_asset_or_404(
    session: SessionDep, ctx: VerifiedOrgContext, asset_id: uuid.UUID
) -> Asset:
    query = select(Asset).where(
        Asset.id == asset_id,
        Asset.organization_id == ctx.organization.id,
    )
    if ctx.role == OrganizationRole.department_manager:
        if ctx.membership.department_id is None:
            raise HTTPException(404, "Department unavailable")
        query = query.where(
            Asset.department_id == ctx.membership.department_id
        )
    asset = session.exec(query).first()
    if not asset:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND, detail="Asset not found"
        )
    return asset


# ---------------------------------------------------------------------------
# Compliance Requirements & Overview
# ---------------------------------------------------------------------------


@router.get(
    "/compliance/requirements", response_model=ComplianceRequirementsPublic
)
def list_compliance_requirements(
    session: SessionDep,
    ctx: VerifiedOrgContext,
) -> Any:
    rows = session.exec(
        select(ComplianceRequirement)
        .where(ComplianceRequirement.organization_id == ctx.organization.id)
        .order_by(ComplianceRequirement.title)
    ).all()
    data = [ComplianceRequirementPublic.model_validate(r) for r in rows]
    return ComplianceRequirementsPublic(data=data, count=len(data))


@router.post(
    "/compliance/requirements",
    response_model=ComplianceRequirementPublic,
    status_code=status.HTTP_201_CREATED,
)
def create_compliance_requirement(
    *,
    session: SessionDep,
    body: ComplianceRequirementCreate,
    ctx: OrgContext = AdminOrAssetManagerCtx,
) -> Any:
    if body.asset_id is not None:
        _get_scoped_asset_or_404(session, ctx, body.asset_id)
    validate_category_in_org(session, ctx.organization.id, body.category_id)

    now = get_datetime_utc()
    req = ComplianceRequirement(
        organization_id=ctx.organization.id,
        asset_id=body.asset_id,
        category_id=body.category_id,
        requirement_type=body.requirement_type.value,
        title=body.title.strip(),
        description=body.description.strip() if body.description else None,
        is_mandatory=body.is_mandatory,
        is_applicable=body.is_applicable,
        warning_days=body.warning_days,
        created_by_user_id=ctx.user.id,
        created_at=now,
        updated_at=now,
    )
    session.add(req)
    session.commit()
    session.refresh(req)
    return req


@router.get("/compliance/overview", response_model=ComplianceOverviewPublic)
def get_compliance_overview(
    session: SessionDep,
    ctx: VerifiedOrgContext,
) -> Any:
    asset_query = select(Asset).where(
        Asset.organization_id == ctx.organization.id
    )
    if ctx.role == OrganizationRole.department_manager:
        if ctx.membership.department_id is None:
            raise HTTPException(404, "Department unavailable")
        asset_query = asset_query.where(
            Asset.department_id == ctx.membership.department_id
        )
    assets = session.exec(asset_query).all()
    reqs = session.exec(
        select(ComplianceRequirement).where(
            ComplianceRequirement.organization_id == ctx.organization.id
        )
    ).all()
    docs = session.exec(
        select(AssetDocument)
        .where(
            AssetDocument.organization_id == ctx.organization.id,
            AssetDocument.is_archived.is_(False),  # type: ignore[attr-defined]
        )
        .order_by(AssetDocument.updated_at.desc())  # type: ignore[attr-defined]
    ).all()

    doc_map: dict[tuple[uuid.UUID, uuid.UUID], AssetDocument] = {}
    for d in docs:
        if d.requirement_id:
            key = (d.asset_id, d.requirement_id)
            if key not in doc_map:
                doc_map[key] = d

    counts: dict[ComplianceState, int] = dict.fromkeys(ComplianceState, 0)
    items: list[ComplianceEvaluationItem] = []

    for asset in assets:
        for req in reqs:
            applies = (
                req.asset_id == asset.id
                or (req.asset_id is None and req.category_id == asset.category_id)
                or (req.asset_id is None and req.category_id is None)
            )
            if not applies:
                continue
            doc = doc_map.get((asset.id, req.id))
            state = evaluate_requirement_state(req, doc)
            counts[state] += 1
            items.append(
                ComplianceEvaluationItem(
                    requirement_id=req.id,
                    asset_id=asset.id,
                    asset_code=asset.asset_code,
                    asset_name=asset.name,
                    requirement_title=req.title,
                    requirement_type=RequirementType(req.requirement_type),
                    is_mandatory=req.is_mandatory,
                    state=state,
                    document_id=doc.id if doc else None,
                    expiry_date=doc.expiry_date if doc else None,
                )
            )

    summary = ComplianceSummaryPublic(
        valid=counts[ComplianceState.valid],
        expiring_soon=counts[ComplianceState.expiring_soon],
        expired=counts[ComplianceState.expired],
        missing=counts[ComplianceState.missing],
        pending_verification=counts[ComplianceState.pending_verification],
        rejected=counts[ComplianceState.rejected],
        not_applicable=counts[ComplianceState.not_applicable],
    )
    return ComplianceOverviewPublic(summary=summary, items=items)


# ---------------------------------------------------------------------------
# Secure Document Vault
# ---------------------------------------------------------------------------


def _to_document_public(doc: AssetDocument) -> AssetDocumentPublic:
    return AssetDocumentPublic(
        id=doc.id,
        organization_id=doc.organization_id,
        asset_id=doc.asset_id,
        requirement_id=doc.requirement_id,
        title=doc.title,
        document_type=RequirementType(doc.document_type),
        description=doc.description,
        issuing_authority=doc.issuing_authority,
        reference_number=doc.reference_number,
        issue_date=doc.issue_date,
        expiry_date=doc.expiry_date,
        verification_status=DocumentVerificationStatus(doc.verification_status),
        verification_notes=doc.verification_notes,
        verified_by_user_id=doc.verified_by_user_id,
        verified_at=doc.verified_at,
        current_version=doc.current_version,
        computed_state=evaluate_document_state(doc),
        created_at=doc.created_at,
        updated_at=doc.updated_at,
    )


@router.get(
    "/assets/{asset_id}/documents", response_model=AssetDocumentsPublic
)
def list_asset_documents(
    asset_id: uuid.UUID,
    session: SessionDep,
    ctx: VerifiedOrgContext,
) -> Any:
    _get_scoped_asset_or_404(session, ctx, asset_id)
    rows = session.exec(
        select(AssetDocument)
        .where(
            AssetDocument.organization_id == ctx.organization.id,
            AssetDocument.asset_id == asset_id,
            AssetDocument.is_archived.is_(False),  # type: ignore[attr-defined]
        )
        .order_by(AssetDocument.updated_at.desc())  # type: ignore[attr-defined]
    ).all()
    data = [_to_document_public(d) for d in rows]
    return AssetDocumentsPublic(data=data, count=len(data))


@router.post(
    "/assets/{asset_id}/documents",
    response_model=AssetDocumentPublic,
    status_code=status.HTTP_201_CREATED,
)
async def upload_asset_document(
    *,
    asset_id: uuid.UUID,
    session: SessionDep,
    file: Annotated[UploadFile, File(...)],
    title: Annotated[str, Form(min_length=2, max_length=160)],
    document_type: Annotated[RequirementType, Form()] = RequirementType.other,
    requirement_id: Annotated[uuid.UUID | None, Form()] = None,
    issuing_authority: Annotated[str | None, Form()] = None,
    reference_number: Annotated[str | None, Form()] = None,
    issue_date: Annotated[datetime | None, Form()] = None,
    expiry_date: Annotated[datetime | None, Form()] = None,
    description: Annotated[str | None, Form()] = None,
    ctx: OrgContext = UploadEvidenceCtx,
) -> Any:
    asset = _get_scoped_asset_or_404(session, ctx, asset_id)
    if requirement_id is not None:
        req = session.exec(
            select(ComplianceRequirement).where(
                ComplianceRequirement.id == requirement_id,
                ComplianceRequirement.organization_id == ctx.organization.id,
            )
        ).first()
        if not req:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Requirement does not belong to this organization",
            )

    raw_bytes = await file.read(MAX_UPLOAD_BYTES + 1)
    mime_type, ext = validate_file_content(
        raw_bytes, file.content_type, ALLOWED_DOC_MIMES
    )

    now = get_datetime_utc()
    doc = AssetDocument(
        organization_id=ctx.organization.id,
        asset_id=asset.id,
        requirement_id=requirement_id,
        title=title.strip(),
        document_type=document_type.value,
        description=description.strip() if description else None,
        issuing_authority=issuing_authority.strip()
        if issuing_authority
        else None,
        reference_number=reference_number.strip()
        if reference_number
        else None,
        issue_date=issue_date,
        expiry_date=expiry_date,
        verification_status=DocumentVerificationStatus.pending.value,
        current_version=1,
        created_by_user_id=ctx.user.id,
        created_at=now,
        updated_at=now,
    )
    session.add(doc)
    session.flush()

    storage_key = build_org_storage_key(
        ctx.organization.id, "documents", doc.id, ext
    )
    upload_private_bytes(storage_key, raw_bytes, mime_type)

    try:
        version = DocumentVersion(
            organization_id=ctx.organization.id,
            document_id=doc.id,
            version_number=1,
            storage_key=storage_key,
            original_filename=(file.filename or f"document{ext}")[:255],
            mime_type=mime_type,
            size_bytes=len(raw_bytes),
            uploaded_by_user_id=ctx.user.id,
            created_at=now,
        )
        session.add(version)
        record_asset_event(
            session,
            organization_id=ctx.organization.id,
            asset_id=asset.id,
            actor_user_id=ctx.user.id,
            event_type=AssetEventType.document_uploaded,
            summary=f"Document uploaded (pending verification): {doc.title}",
        )
        session.commit()
        session.refresh(doc)
    except Exception:
        session.rollback()
        delete_private_bytes(storage_key)
        raise

    return _to_document_public(doc)


@router.post(
    "/documents/{doc_id}/renew", response_model=AssetDocumentPublic
)
async def renew_asset_document(
    *,
    doc_id: uuid.UUID,
    session: SessionDep,
    file: Annotated[UploadFile, File(...)],
    expiry_date: Annotated[datetime | None, Form()] = None,
    reference_number: Annotated[str | None, Form()] = None,
    ctx: OrgContext = UploadEvidenceCtx,
) -> Any:
    doc = session.exec(
        select(AssetDocument).where(
            AssetDocument.id == doc_id,
            AssetDocument.organization_id == ctx.organization.id,
        )
    ).first()
    if not doc:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND, detail="Document not found"
        )
    _get_scoped_asset_or_404(session, ctx, doc.asset_id)

    raw_bytes = await file.read(MAX_UPLOAD_BYTES + 1)
    mime_type, ext = validate_file_content(
        raw_bytes, file.content_type, ALLOWED_DOC_MIMES
    )
    storage_key = build_org_storage_key(
        ctx.organization.id, "documents", doc.id, ext
    )
    upload_private_bytes(storage_key, raw_bytes, mime_type)

    now = get_datetime_utc()
    next_ver = doc.current_version + 1
    try:
        doc.current_version = next_ver
        doc.verification_status = DocumentVerificationStatus.pending.value
        doc.verification_notes = None
        doc.verified_by_user_id = None
        doc.verified_at = None
        if expiry_date is not None:
            doc.expiry_date = expiry_date
        if reference_number is not None:
            doc.reference_number = reference_number.strip() or None
        doc.updated_at = now
        session.add(doc)

        session.add(
            DocumentVersion(
                organization_id=ctx.organization.id,
                document_id=doc.id,
                version_number=next_ver,
                storage_key=storage_key,
                original_filename=(file.filename or f"document{ext}")[:255],
                mime_type=mime_type,
                size_bytes=len(raw_bytes),
                uploaded_by_user_id=ctx.user.id,
                created_at=now,
            )
        )
        record_asset_event(
            session,
            organization_id=ctx.organization.id,
            asset_id=doc.asset_id,
            actor_user_id=ctx.user.id,
            event_type=AssetEventType.document_renewed,
            summary=f"Document renewed (v{next_ver}): {doc.title}",
        )
        session.commit()
        session.refresh(doc)
    except Exception:
        session.rollback()
        delete_private_bytes(storage_key)
        raise

    return _to_document_public(doc)


@router.post(
    "/documents/{doc_id}/verify", response_model=AssetDocumentPublic
)
def verify_asset_document(
    *,
    doc_id: uuid.UUID,
    session: SessionDep,
    body: DocumentVerifyRequest,
    ctx: OrgContext = AdminOrAssetManagerCtx,
) -> Any:
    doc = session.exec(
        select(AssetDocument).where(
            AssetDocument.id == doc_id,
            AssetDocument.organization_id == ctx.organization.id,
        )
    ).first()
    if not doc:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND, detail="Document not found"
        )
    if body.status == DocumentVerificationStatus.pending:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Verification decision must be verified or rejected",
        )

    now = get_datetime_utc()
    doc.verification_status = body.status.value
    doc.verification_notes = body.notes.strip() if body.notes else None
    doc.verified_by_user_id = ctx.user.id
    doc.verified_at = now
    doc.updated_at = now
    session.add(doc)

    event_type = (
        AssetEventType.document_verified
        if body.status == DocumentVerificationStatus.verified
        else AssetEventType.document_rejected
    )
    record_asset_event(
        session,
        organization_id=ctx.organization.id,
        asset_id=doc.asset_id,
        actor_user_id=ctx.user.id,
        event_type=event_type,
        summary=f"Document {body.status.value}: {doc.title}",
    )
    session.commit()
    session.refresh(doc)
    return _to_document_public(doc)


@router.get(
    "/documents/{doc_id}/versions", response_model=list[DocumentVersionPublic]
)
def list_document_versions(
    doc_id: uuid.UUID,
    session: SessionDep,
    ctx: VerifiedOrgContext,
) -> Any:
    doc = session.exec(
        select(AssetDocument).where(
            AssetDocument.id == doc_id,
            AssetDocument.organization_id == ctx.organization.id,
        )
    ).first()
    if not doc:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND, detail="Document not found"
        )
    _get_scoped_asset_or_404(session, ctx, doc.asset_id)

    versions = session.exec(
        select(DocumentVersion)
        .where(
            DocumentVersion.document_id == doc.id,
            DocumentVersion.organization_id == ctx.organization.id,
        )
        .order_by(DocumentVersion.version_number.desc())  # type: ignore[attr-defined]
    ).all()
    return [DocumentVersionPublic.model_validate(v) for v in versions]


@router.get("/documents/{doc_id}/download")
def download_document(
    doc_id: uuid.UUID,
    session: SessionDep,
    ctx: VerifiedOrgContext,
    version: int | None = None,
) -> Response:
    doc = session.exec(
        select(AssetDocument).where(
            AssetDocument.id == doc_id,
            AssetDocument.organization_id == ctx.organization.id,
        )
    ).first()
    if not doc:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND, detail="Document not found"
        )
    _get_scoped_asset_or_404(session, ctx, doc.asset_id)

    target_ver = version or doc.current_version
    ver_row = session.exec(
        select(DocumentVersion).where(
            DocumentVersion.document_id == doc.id,
            DocumentVersion.organization_id == ctx.organization.id,
            DocumentVersion.version_number == target_ver,
        )
    ).first()
    if not ver_row:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Document version not found",
        )

    content = download_private_bytes(ver_row.storage_key)
    return Response(
        content=content,
        media_type=ver_row.mime_type,
        headers={
            "Content-Disposition": "attachment; filename*=UTF-8''" + quote(ver_row.original_filename, safe=""),
            "Cache-Control": "private, no-store",
            "X-Content-Type-Options": "nosniff",
        },
    )


# ---------------------------------------------------------------------------
# Asset Primary Photograph Upload & Authorized Serving
# ---------------------------------------------------------------------------


@router.post("/assets/{asset_id}/photo")
async def upload_asset_photo(
    asset_id: uuid.UUID,
    session: SessionDep,
    file: Annotated[UploadFile, File(...)],
    ctx: OrgContext = UploadEvidenceCtx,
) -> dict[str, str]:
    asset = _get_scoped_asset_or_404(session, ctx, asset_id)
    raw_bytes = await file.read(MAX_UPLOAD_BYTES + 1)
    mime_type, ext = validate_file_content(
        raw_bytes, file.content_type, ALLOWED_PHOTO_MIMES
    )

    storage_key = build_org_storage_key(
        ctx.organization.id, "photos", asset.id, ext
    )
    upload_private_bytes(storage_key, raw_bytes, mime_type)

    asset.photo_url = storage_key
    asset.updated_at = get_datetime_utc()
    session.add(asset)
    record_asset_event(
        session,
        organization_id=ctx.organization.id,
        asset_id=asset.id,
        actor_user_id=ctx.user.id,
        event_type=AssetEventType.photo_updated,
        summary=f"Primary photograph updated for {asset.asset_code}",
    )
    session.commit()
    return {"photo_endpoint": f"/api/v1/organizations/{ctx.organization.id}/assets/{asset.id}/photo"}


@router.get("/assets/{asset_id}/photo")
def get_asset_photo(
    asset_id: uuid.UUID,
    session: SessionDep,
    ctx: VerifiedOrgContext,
) -> Response:
    asset = _get_scoped_asset_or_404(session, ctx, asset_id)
    photo_key = asset.photo_url
    prefix = f"{asset.organization_id}/photos/{asset.id}/"
    if not photo_key or not photo_key.startswith(prefix) or not re.fullmatch(
        r"[0-9a-f]{32}\.(png|jpg|webp)", photo_key.removeprefix(prefix)
    ):
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND, detail="No photo uploaded"
        )
    content = download_private_bytes(photo_key)
    ext = photo_key.rsplit(".", 1)[-1]
    mime = (
        "image/png"
        if ext == "png"
        else "image/webp"
        if ext == "webp"
        else "image/jpeg"
    )
    return Response(content=content, media_type=mime, headers={"Cache-Control":"private, no-store", "X-Content-Type-Options":"nosniff"})
