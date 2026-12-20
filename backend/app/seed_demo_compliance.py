"""Idempotent Phase 4 demo seeder: compliance requirements & synthetic PDFs."""

from datetime import UTC, datetime, timedelta

from sqlmodel import Session, select

from app.models import (
    Asset,
    AssetDocument,
    AssetEvent,
    AssetEventType,
    ComplianceRequirement,
    DocumentVerificationStatus,
    DocumentVersion,
    Organization,
    RequirementType,
    User,
    get_datetime_utc,
)
from app.services.storage import build_org_storage_key, upload_private_bytes


def _make_demo_pdf(title: str, asset_code: str, note: str) -> bytes:
    """Generate a minimal valid PDF clearly marked as synthetic demo."""
    text = f"SYNTHETIC DEMO - NOT AN OFFICIAL CERTIFICATE | {asset_code} | {title} | {note}"
    stream = f"BT /F1 10 Tf 40 720 Td ({text[:90]}) Tj ET".encode("latin-1", "replace")
    return (
        b"%PDF-1.4\n"
        b"1 0 obj << /Type /Catalog /Pages 2 0 R >> endobj\n"
        b"2 0 obj << /Type /Pages /Kids [3 0 R] /Count 1 >> endobj\n"
        b"3 0 obj << /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 4 0 R >> endobj\n"
        b"4 0 obj << /Length "
        + str(len(stream)).encode()
        + b" >> stream\n"
        + stream
        + b"\nendstream endobj\n"
        b"xref\n0 5\n0000000000 65535 f \n"
        b"trailer << /Size 5 /Root 1 0 R >>\nstartxref\n0\n%%EOF\n"
    )


def seed_org_compliance(
    session: Session,
    org: Organization,
    owner: User,
) -> None:
    existing = session.exec(
        select(ComplianceRequirement).where(
            ComplianceRequirement.organization_id == org.id
        )
    ).first()
    if existing:
        return

    assets = session.exec(
        select(Asset).where(Asset.organization_id == org.id)
    ).all()
    if len(assets) < 5:
        return

    now = get_datetime_utc()
    today = datetime.now(UTC)
    a0, a1, a2, a3, a4 = assets[0], assets[1], assets[2], assets[3], assets[4]

    req_safety = ComplianceRequirement(
        organization_id=org.id,
        asset_id=a0.id,
        requirement_type=RequirementType.safety_inspection.value,
        title="Annual Safety Inspection Certificate",
        is_mandatory=True,
        warning_days=30,
        created_by_user_id=owner.id,
        created_at=now,
        updated_at=now,
    )
    req_cal = ComplianceRequirement(
        organization_id=org.id,
        asset_id=a1.id,
        requirement_type=RequirementType.calibration.value,
        title="ISO Calibration Certificate",
        is_mandatory=True,
        warning_days=30,
        created_by_user_id=owner.id,
        created_at=now,
        updated_at=now,
    )
    req_permit = ComplianceRequirement(
        organization_id=org.id,
        asset_id=a2.id,
        requirement_type=RequirementType.operating_permit.value,
        title="Environmental Operating Permit",
        is_mandatory=True,
        warning_days=30,
        created_by_user_id=owner.id,
        created_at=now,
        updated_at=now,
    )
    req_missing = ComplianceRequirement(
        organization_id=org.id,
        asset_id=a3.id,
        requirement_type=RequirementType.commissioning.value,
        title="Commissioning Acceptance Certificate",
        is_mandatory=True,
        warning_days=30,
        created_by_user_id=owner.id,
        created_at=now,
        updated_at=now,
    )
    req_pending = ComplianceRequirement(
        organization_id=org.id,
        asset_id=a4.id,
        requirement_type=RequirementType.insurance.value,
        title="Equipment Insurance Schedule",
        is_mandatory=True,
        warning_days=30,
        created_by_user_id=owner.id,
        created_at=now,
        updated_at=now,
    )
    for r in (req_safety, req_cal, req_permit, req_missing, req_pending):
        session.add(r)
    session.flush()

    doc_specs = [
        (
            a0,
            req_safety,
            "Safety Inspection 2026 (Renewed)",
            DocumentVerificationStatus.verified,
            today + timedelta(days=240),
            2,
        ),
        (
            a1,
            req_cal,
            "Calibration Certificate",
            DocumentVerificationStatus.verified,
            today + timedelta(days=12),
            1,
        ),
        (
            a2,
            req_permit,
            "Operating Permit",
            DocumentVerificationStatus.verified,
            today - timedelta(days=15),
            1,
        ),
        (
            a4,
            req_pending,
            "Insurance Schedule",
            DocumentVerificationStatus.pending,
            today + timedelta(days=180),
            1,
        ),
    ]

    for asset, req, title, ver_status, expiry, versions in doc_specs:
        doc = AssetDocument(
            organization_id=org.id,
            asset_id=asset.id,
            requirement_id=req.id,
            title=title,
            document_type=req.requirement_type,
            issuing_authority="Synthetic Demo Authority",
            reference_number=f"DEMO-{asset.asset_code}",
            issue_date=today - timedelta(days=90),
            expiry_date=expiry,
            verification_status=ver_status.value,
            verified_by_user_id=owner.id
            if ver_status == DocumentVerificationStatus.verified
            else None,
            verified_at=now
            if ver_status == DocumentVerificationStatus.verified
            else None,
            current_version=versions,
            created_by_user_id=owner.id,
            created_at=now,
            updated_at=now,
        )
        session.add(doc)
        session.flush()

        for v in range(1, versions + 1):
            pdf_bytes = _make_demo_pdf(title, asset.asset_code, f"v{v}")
            key = build_org_storage_key(org.id, "documents", doc.id, ".pdf")
            upload_private_bytes(key, pdf_bytes, "application/pdf")
            session.add(
                DocumentVersion(
                    organization_id=org.id,
                    document_id=doc.id,
                    version_number=v,
                    storage_key=key,
                    original_filename=f"{asset.asset_code}_v{v}.pdf",
                    mime_type="application/pdf",
                    size_bytes=len(pdf_bytes),
                    uploaded_by_user_id=owner.id,
                    created_at=now,
                )
            )

        session.add(
            AssetEvent(
                organization_id=org.id,
                asset_id=asset.id,
                actor_user_id=owner.id,
                event_type=AssetEventType.document_uploaded.value,
                summary=f"Demo compliance document seeded: {title}",
                created_at=now,
            )
        )
