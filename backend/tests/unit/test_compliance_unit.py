"""Non-mutating unit tests for Phase 4 compliance states and secure storage validation."""

import uuid
from datetime import UTC, datetime, timedelta

import pytest
from fastapi import HTTPException

from app.models import (
    AssetDocument,
    ComplianceRequirement,
    ComplianceState,
    DocumentVerificationStatus,
    RequirementType,
    get_datetime_utc,
)
from app.services.compliance import (
    evaluate_document_state,
    evaluate_requirement_state,
)
from app.services.storage import (
    ALLOWED_DOC_MIMES,
    build_org_storage_key,
    validate_file_content,
)


def _make_req(
    *, is_applicable: bool = True, warning_days: int = 30
) -> ComplianceRequirement:
    now = get_datetime_utc()
    return ComplianceRequirement(
        id=uuid.uuid4(),
        organization_id=uuid.uuid4(),
        requirement_type=RequirementType.safety_inspection.value,
        title="Safety Certificate",
        is_mandatory=True,
        is_applicable=is_applicable,
        warning_days=warning_days,
        created_by_user_id=uuid.uuid4(),
        created_at=now,
        updated_at=now,
    )


def _make_doc(
    *,
    verification: DocumentVerificationStatus,
    expiry_days: int | None,
) -> AssetDocument:
    now = datetime.now(UTC)
    return AssetDocument(
        id=uuid.uuid4(),
        organization_id=uuid.uuid4(),
        asset_id=uuid.uuid4(),
        title="Cert",
        document_type=RequirementType.safety_inspection.value,
        verification_status=verification.value,
        expiry_date=(now + timedelta(days=expiry_days))
        if expiry_days is not None
        else None,
        created_by_user_id=uuid.uuid4(),
        created_at=now,
        updated_at=now,
    )


def test_compliance_state_evaluation_matrix() -> None:
    now = datetime.now(UTC)
    req = _make_req(warning_days=30)

    assert evaluate_requirement_state(req, None, now=now) == ComplianceState.missing
    assert (
        evaluate_requirement_state(_make_req(is_applicable=False), None, now=now)
        == ComplianceState.not_applicable
    )
    assert (
        evaluate_document_state(
            _make_doc(verification=DocumentVerificationStatus.pending, expiry_days=100),
            now=now,
        )
        == ComplianceState.pending_verification
    )
    assert (
        evaluate_document_state(
            _make_doc(verification=DocumentVerificationStatus.rejected, expiry_days=100),
            now=now,
        )
        == ComplianceState.rejected
    )
    assert (
        evaluate_document_state(
            _make_doc(verification=DocumentVerificationStatus.verified, expiry_days=-2),
            now=now,
        )
        == ComplianceState.expired
    )
    assert (
        evaluate_document_state(
            _make_doc(verification=DocumentVerificationStatus.verified, expiry_days=10),
            warning_days=30,
            now=now,
        )
        == ComplianceState.expiring_soon
    )
    assert (
        evaluate_document_state(
            _make_doc(verification=DocumentVerificationStatus.verified, expiry_days=90),
            warning_days=30,
            now=now,
        )
        == ComplianceState.valid
    )


def test_validate_file_content_accepts_valid_pdf_and_rejects_spoofed() -> None:
    mime, ext = validate_file_content(
        b"%PDF-1.4\n%SYNTHETIC DEMO", "application/pdf", ALLOWED_DOC_MIMES
    )
    assert mime == "application/pdf"
    assert ext == ".pdf"

    with pytest.raises(HTTPException) as exc:
        validate_file_content(b"not-a-pdf", "application/pdf", ALLOWED_DOC_MIMES)
    assert exc.value.status_code == 400


def test_storage_key_is_org_scoped_without_traversal() -> None:
    org_id = uuid.uuid4()
    entity_id = uuid.uuid4()
    key = build_org_storage_key(org_id, "documents", entity_id, ".pdf")
    assert key.startswith(f"{org_id}/documents/{entity_id}/")
    assert ".." not in key
