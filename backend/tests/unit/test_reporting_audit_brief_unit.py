"""Non-mutating unit tests for Phase 7 Reporting, CSV/PDF Export, and OrbitBrief."""

import uuid
from unittest.mock import MagicMock, patch

import pytest

from app.models import (
    Asset,
    AssetCriticality,
    AssetStatus,
    Organization,
    ReadinessState,
    get_datetime_utc,
)
from app.services.orbit_brief import (
    build_allowlisted_evidence,
    generate_orbit_brief,
    is_synthetic_demo_org,
)
from app.services.reporting import (
    export_report_csv,
    export_report_pdf,
    generate_report,
)


def _make_org(slug: str = "northstar-facilities") -> Organization:
    return Organization(
        id=uuid.uuid4(),
        name="Northstar Facilities",
        slug=slug,
        created_at=get_datetime_utc(),
    )


def _make_asset(org_id: uuid.UUID) -> Asset:
    now = get_datetime_utc()
    return Asset(
        id=uuid.uuid4(),
        organization_id=org_id,
        asset_code="AST-RPT-1",
        name="CNC Mill",
        status=AssetStatus.active.value,
        criticality=AssetCriticality.high.value,
        purchase_cost=25000.0,
        currency="USD",
        created_by_user_id=uuid.uuid4(),
        created_at=now,
        updated_at=now,
    )


def test_csv_formula_injection_and_pdf_export() -> None:
    org = _make_org()
    asset = _make_asset(org.id)
    asset.name = "=CMD|'/C calc'!A0"
    session = MagicMock()
    session.exec.return_value.all.return_value = [asset]

    report = generate_report(session, org, "asset_inventory")
    csv_bytes = export_report_csv(report)
    csv_text = csv_bytes.decode("utf-8-sig")
    assert "'=CMD" in csv_text

    pdf_bytes = export_report_pdf(report)
    assert pdf_bytes.startswith(b"%PDF")


@pytest.mark.parametrize("slug", ["ordinary-org", "northstar-facilities"])
def test_untrusted_org_uses_local_advisory_even_with_provider_enabled(
    slug: str,
) -> None:
    org = _make_org(slug=slug)
    asset = _make_asset(org.id)
    payload = {"readiness_state": "ready", "blocker_count": 0, "warning_count": 0}
    with (
        patch("app.services.orbit_brief.settings.GEMINI_ENABLED", True),
        patch("app.services.orbit_brief.settings.GEMINI_API_KEY", "mock-only"),
        patch("app.services.orbit_brief.settings.GEMINI_TRUSTED_DEMO_ORG_IDS", []),
        patch(
            "app.services.orbit_brief.build_allowlisted_evidence",
            return_value=(payload, []),
        ),
        patch("google.genai.Client") as provider,
    ):
        assert not is_synthetic_demo_org(org)
        brief = generate_orbit_brief(MagicMock(), org, asset)
        provider.assert_not_called()
    assert brief.mode == "rule_based"
    assert "External AI is unavailable for this organization" in brief.disclaimer


@patch("app.services.orbit_brief.settings.GEMINI_ENABLED", False)
def test_orbit_brief_allowlist_excludes_pii_and_falls_back_when_disabled() -> None:
    org = _make_org(slug="northstar-facilities")
    asset = _make_asset(org.id)
    session = MagicMock()
    mock_readiness = MagicMock(
        state=ReadinessState.ready,
        blockers=[],
        warnings=[],
    )
    mock_costs = MagicMock(
        currency="USD",
        total_recorded_ownership_cost=25000.0,
        repair_frequency=0,
    )
    with (
        patch(
            "app.services.orbit_brief.evaluate_asset_readiness",
            return_value=mock_readiness,
        ),
        patch(
            "app.services.orbit_brief.compute_asset_cost_breakdown",
            return_value=mock_costs,
        ),
    ):
        payload, _refs = build_allowlisted_evidence(session, org, asset)
        assert "email" not in payload
        assert "name" not in payload
        assert payload["asset_code"] == "AST-RPT-1"

        brief = generate_orbit_brief(session, org, asset)
        assert brief.mode == "rule_based"
        assert "AST-RPT-1" in brief.summary


@pytest.mark.parametrize("status", [401, 403, 429, 503])
def test_provider_http_error_keeps_rule_based_brief(status: int) -> None:
    from google.genai.errors import APIError

    org = _make_org(slug="northstar-facilities")
    asset = _make_asset(org.id)
    payload = {
        "asset_code": asset.asset_code,
        "readiness_state": ReadinessState.ready.value,
        "blocker_count": 0,
        "warning_count": 0,
    }
    with (
        patch("app.services.orbit_brief.settings.GEMINI_ENABLED", True),
        patch("app.services.orbit_brief.settings.GEMINI_API_KEY", "mock-only"),
        patch(
            "app.services.orbit_brief.build_allowlisted_evidence",
            return_value=(payload, []),
        ),
        patch(
            "app.services.orbit_brief.settings.GEMINI_TRUSTED_DEMO_ORG_IDS", [org.id]
        ),
        patch("google.genai.Client") as provider,
    ):
        provider.return_value.models.generate_content.side_effect = APIError(
            status, {"error": {"message": "Simulated provider rejection"}}
        )
        brief = generate_orbit_brief(MagicMock(), org, asset)
        provider.return_value.models.generate_content.assert_called_once()
    assert brief.mode == "rule_based"
    assert "AI provider unavailable" in brief.disclaimer
