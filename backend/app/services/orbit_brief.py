"""Optional Gemini Advisory Service â€” OrbitBrief (Phase 7)."""

import json
import uuid
from datetime import UTC, datetime

from pydantic import BaseModel
from sqlmodel import Session

from app.core.config import settings
from app.models import Asset, Organization
from app.services.costs import compute_asset_cost_breakdown
from app.services.readiness import READINESS_POLICY_VERSION, evaluate_asset_readiness
from app.services.request_limits import RateLimit

DEMO_ORG_SLUGS = {"northstar-facilities", "meridian-campus"}
_PROVIDER_LIMIT = RateLimit(12)


class OrbitBriefEvidenceRef(BaseModel):
    record_type: str
    record_id: str
    label: str


class OrbitBriefPublic(BaseModel):
    asset_id: uuid.UUID
    asset_code: str
    mode: str  # "gemini" | "rule_based"
    model: str | None
    generated_at: datetime
    summary: str
    evidence_refs: list[OrbitBriefEvidenceRef]
    disclaimer: str


def is_synthetic_demo_org(org: Organization) -> bool:
    slug = (org.slug or "").lower()
    return org.id in settings.GEMINI_TRUSTED_DEMO_ORG_IDS and slug in DEMO_ORG_SLUGS


def build_allowlisted_evidence(
    session: Session,
    org: Organization,
    asset: Asset,
    *,
    include_costs: bool = True,
) -> tuple[dict[str, object], list[OrbitBriefEvidenceRef]]:
    """Build strictly allowlisted, PII-free structured evidence for OrbitBrief."""
    readiness = evaluate_asset_readiness(session, org.id, asset)

    refs: list[OrbitBriefEvidenceRef] = []
    for f in readiness.blockers:
        refs.append(
            OrbitBriefEvidenceRef(
                record_type=f.record_type,
                record_id=str(f.record_id),
                label=f"Blocker: {f.title}",
            )
        )
    for f in readiness.warnings:
        refs.append(
            OrbitBriefEvidenceRef(
                record_type=f.record_type,
                record_id=str(f.record_id),
                label=f"Warning: {f.title}",
            )
        )

    payload: dict[str, object] = {
        "asset_code": asset.asset_code,
        "criticality": asset.criticality,
        "lifecycle_status": asset.status,
        "readiness_state": readiness.state.value,
        "policy_version": READINESS_POLICY_VERSION,
        "blocker_count": len(readiness.blockers),
        "warning_count": len(readiness.warnings),
        "finding_types": {
            str(f.record_id): [f.severity, f.record_type]
            for f in [*readiness.blockers, *readiness.warnings]
        },
        "evidence_ids": [r.record_id for r in refs],
    }
    if readiness.state.value == "insufficient_evidence":
        payload["assessment_guidance"] = readiness.explanation
    if include_costs:
        costs = compute_asset_cost_breakdown(session, org.id, asset)
        payload["currency"] = costs.currency
        payload["total_recorded_cost"] = (
            str(costs.total_recorded_ownership_cost)
            if costs.total_recorded_ownership_cost is not None
            else "unrecorded"
        )
        payload["repair_frequency"] = costs.repair_frequency
        if costs.other_currencies:
            payload["other_cost_currencies"] = ", ".join(costs.other_currencies)
    return payload, refs


def _rule_based_brief(
    asset: Asset,
    payload: dict[str, object],
    refs: list[OrbitBriefEvidenceRef],
    reason: str | None = None,
) -> OrbitBriefPublic:
    state = str(payload["readiness_state"]).replace("_", " ")
    blockers = payload["blocker_count"]
    warnings = payload["warning_count"]
    summary = (
        f"Asset {asset.asset_code} ({asset.criticality} criticality, {asset.status}) "
        f"is currently assessed as '{state}' under {READINESS_POLICY_VERSION} with {blockers} blocker(s) and {warnings} warning(s)."
    )
    if "assessment_guidance" in payload:
        summary += f" {payload['assessment_guidance']}"
    if "total_recorded_cost" in payload:
        cost_str = f"{payload['currency']} {payload['total_recorded_cost']}"
        summary += f" Total recorded ownership expenditure is {cost_str} across {payload['repair_frequency']} corrective work order(s)."
    if "other_cost_currencies" in payload:
        summary += f" Expenses in {payload['other_cost_currencies']} are excluded from that asset-currency total."
    disclaimer = "Deterministic rule-based evidence summary. Advisory only; does not modify readiness or financial records."
    if reason:
        disclaimer = f"{reason}. {disclaimer}"
    return OrbitBriefPublic(
        asset_id=asset.id,
        asset_code=asset.asset_code,
        mode="rule_based",
        model=None,
        generated_at=datetime.now(UTC),
        summary=summary,
        evidence_refs=refs,
        disclaimer=disclaimer,
    )


def generate_orbit_brief(
    session: Session,
    org: Organization,
    asset: Asset,
    *,
    include_costs: bool = True,
) -> OrbitBriefPublic:
    """Generate an OrbitBrief using Gemini (if enabled & eligible) or deterministic fallback."""
    payload, refs = build_allowlisted_evidence(
        session, org, asset, include_costs=include_costs
    )

    if not is_synthetic_demo_org(org):
        return _rule_based_brief(
            asset, payload, refs, "External AI is unavailable for this organization"
        )
    if not settings.GEMINI_ENABLED or not settings.GEMINI_API_KEY.strip():
        return _rule_based_brief(asset, payload, refs, "External AI is not configured")

    if not _PROVIDER_LIMIT.allow(str(org.id)):
        return _rule_based_brief(asset, payload, refs, "External AI is temporarily busy")

    try:
        from google import genai
        from google.genai import types

        client = genai.Client(
            api_key=settings.GEMINI_API_KEY,
            http_options=types.HttpOptions(timeout=25_000),
        )
        prompt = (
            "Choose supporting evidence for the recorded verdict. Return JSON with only "
            "'referenced_ids' (a list of IDs from evidence_ids). Do not reassess readiness.\n"
            f"Evidence: {json.dumps({
                'readiness_state': payload.get('readiness_state'),
                'finding_types': payload.get('finding_types', {}),
                'evidence_ids': payload.get('evidence_ids', []),
            })}"
        )
        response = client.models.generate_content(
            model=settings.GEMINI_MODEL,
            contents=prompt,
            config=types.GenerateContentConfig(
                response_mime_type="application/json",
                max_output_tokens=256,
                temperature=0.2,
            ),
        )
        parsed = json.loads(response.text or "{}")
        # Free-form model text cannot replace the recorded verdict or counts.
        summary = _rule_based_brief(asset, payload, refs).summary

        valid_ids = {r.record_id for r in refs}
        returned_ids = [
            str(rid)
            for rid in parsed.get("referenced_ids", [])
            if str(rid) in valid_ids
        ]
        if not returned_ids:
            return _rule_based_brief(asset, payload, refs)
        filtered_refs = [r for r in refs if r.record_id in returned_ids]

        return OrbitBriefPublic(
            asset_id=asset.id,
            asset_code=asset.asset_code,
            mode="gemini",
            model=settings.GEMINI_MODEL,
            generated_at=datetime.now(UTC),
            summary=summary,
            evidence_refs=filtered_refs,
            disclaimer="Policy summary with AI-assisted evidence selection. Verify against authoritative records.",
        )
    except Exception:
        return _rule_based_brief(asset, payload, refs, "AI provider unavailable")
