"""Optional Gemini Advisory Service — OrbitBrief (Phase 7)."""

import json
import uuid
from datetime import UTC, datetime

from pydantic import BaseModel
from sqlmodel import Session

from app.core.config import settings
from app.models import Asset, Organization
from app.services.costs import compute_asset_cost_breakdown
from app.services.readiness import evaluate_asset_readiness

DEMO_ORG_SLUGS = {"northstar-facilities", "meridian-campus"}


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
    return slug in DEMO_ORG_SLUGS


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
        "blocker_count": len(readiness.blockers),
        "warning_count": len(readiness.warnings),
        "evidence_ids": [r.record_id for r in refs],
    }
    if include_costs:
        costs = compute_asset_cost_breakdown(session, org.id, asset)
        payload["currency"] = costs.currency
        payload["total_recorded_cost"] = (
            str(costs.total_recorded_ownership_cost)
            if costs.total_recorded_ownership_cost is not None
            else "unrecorded"
        )
        payload["repair_frequency"] = costs.repair_frequency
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
        f"is currently assessed as '{state}' with {blockers} blocker(s) and {warnings} warning(s)."
    )
    if "total_recorded_cost" in payload:
        cost_str = f"{payload['currency']} {payload['total_recorded_cost']}"
        summary += f" Total recorded ownership expenditure is {cost_str} across {payload['repair_frequency']} corrective work order(s)."
    if reason:
        summary += f" (Rule-based fallback: {reason}.)"
    return OrbitBriefPublic(
        asset_id=asset.id,
        asset_code=asset.asset_code,
        mode="rule_based",
        model=None,
        generated_at=datetime.now(UTC),
        summary=summary,
        evidence_refs=refs,
        disclaimer="Deterministic rule-based evidence summary. Advisory only; does not modify readiness or financial records.",
    )


def generate_orbit_brief(
    session: Session,
    org: Organization,
    asset: Asset,
    *,
    include_costs: bool = True,
) -> OrbitBriefPublic:
    """Generate an OrbitBrief using Gemini (if enabled & eligible) or deterministic fallback."""
    if not is_synthetic_demo_org(org):
        raise PermissionError(
            "OrbitBrief AI advisory is restricted to verified synthetic demonstration organizations."
        )

    payload, refs = build_allowlisted_evidence(
        session, org, asset, include_costs=include_costs
    )

    if not settings.GEMINI_ENABLED or not settings.GEMINI_API_KEY.strip():
        return _rule_based_brief(asset, payload, refs)

    try:
        from google import genai
        from google.genai import types

        client = genai.Client(
            api_key=settings.GEMINI_API_KEY,
            http_options=types.HttpOptions(timeout=25_000),
        )
        prompt = (
            "You are AssetOrbit OrbitBrief. Synthesize the following allowlisted, non-sensitive "
            "asset evidence into a concise 2-3 sentence management brief. Do not invent numbers, "
            "scores, or record IDs. Return JSON with keys 'summary' (string) and 'referenced_ids' (list of strings).\n"
            f"Evidence: {json.dumps(payload)}"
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
        summary = str(parsed.get("summary", "")).strip()
        if not summary:
            return _rule_based_brief(asset, payload, refs, "empty AI response")

        valid_ids = {r.record_id for r in refs}
        returned_ids = [
            str(rid) for rid in parsed.get("referenced_ids", []) if str(rid) in valid_ids
        ]
        filtered_refs = [r for r in refs if r.record_id in returned_ids] or refs

        return OrbitBriefPublic(
            asset_id=asset.id,
            asset_code=asset.asset_code,
            mode="gemini",
            model=settings.GEMINI_MODEL,
            generated_at=datetime.now(UTC),
            summary=summary,
            evidence_refs=filtered_refs,
            disclaimer="AI-synthesized advisory brief from allowlisted synthetic evidence. Verify against authoritative records.",
        )
    except Exception:
        return _rule_based_brief(asset, payload, refs, "AI provider unavailable")
