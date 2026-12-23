"""Non-mutating unit tests for Phase 5 Readiness Intelligence Engine."""

import uuid
from datetime import UTC, datetime, timedelta, timezone
from unittest.mock import MagicMock, patch

import pytest

from app.models import (
    Asset,
    AssetCriticality,
    AssetStatus,
    Inspection,
    InspectionOutcome,
    PreventiveIntervalUnit,
    PreventiveSchedule,
    ReadinessState,
    WorkOrder,
    WorkOrderPriority,
    WorkOrderStatus,
    get_datetime_utc,
)
from app.services.compliance import AssetComplianceFacts
from app.services.readiness import ReadinessRecords, assess, evaluate_asset_readiness


def _make_asset(
    *,
    status: AssetStatus = AssetStatus.active,
    criticality: AssetCriticality = AssetCriticality.high,
) -> Asset:
    now = get_datetime_utc()
    return Asset(
        id=uuid.uuid4(),
        organization_id=uuid.uuid4(),
        asset_code="AST-001",
        name="Test Asset",
        status=status.value,
        criticality=criticality.value,
        created_by_user_id=uuid.uuid4(),
        created_at=now,
        updated_at=now,
    )


def _empty_facts(asset_id: uuid.UUID) -> AssetComplianceFacts:
    return AssetComplianceFacts(
        asset_id=asset_id,
        missing_mandatory_ids=[],
        expired_mandatory_ids=[],
        unverified_or_rejected_mandatory_ids=[],
        expiring_soon_ids=[],
        valid_verified_ids=[],
    )


def test_retired_asset_is_not_applicable() -> None:
    session = MagicMock()
    asset = _make_asset(status=AssetStatus.retired)
    res = evaluate_asset_readiness(session, asset.organization_id, asset)
    assert res.state == ReadinessState.not_applicable
    assert res.blockers == []


def test_unassessed_asset_is_insufficient_evidence() -> None:
    session = MagicMock()
    session.exec.return_value.all.return_value = []
    asset = _make_asset()
    with patch(
        "app.services.readiness.get_asset_compliance_facts",
        return_value=_empty_facts(asset.id),
    ):
        res = evaluate_asset_readiness(session, asset.organization_id, asset)
    assert res.state == ReadinessState.insufficient_evidence


def test_critical_work_order_produces_not_ready_blocker() -> None:
    now = datetime.now(UTC)
    asset = _make_asset(criticality=AssetCriticality.critical)
    wo = WorkOrder(
        id=uuid.uuid4(),
        organization_id=asset.organization_id,
        asset_id=asset.id,
        wo_number="WO-0001",
        title="Compressor fault",
        description="High pressure trip",
        priority=WorkOrderPriority.critical.value,
        status=WorkOrderStatus.open.value,
        created_by_user_id=uuid.uuid4(),
        created_at=now,
        updated_at=now,
    )
    session = MagicMock()
    session.exec.return_value.all.side_effect = [
        [wo],  # open_wos
        [],  # failed_insps
        [],  # schedules
    ]
    with patch(
        "app.services.readiness.get_asset_compliance_facts",
        return_value=_empty_facts(asset.id),
    ):
        res = evaluate_asset_readiness(session, asset.organization_id, asset, now=now)
    assert res.state == ReadinessState.not_ready
    assert len(res.blockers) == 1
    assert res.blockers[0].record_type == "work_order"


def test_upcoming_maintenance_produces_attention_required() -> None:
    now = datetime.now(UTC)
    asset = _make_asset(criticality=AssetCriticality.medium)
    sched = PreventiveSchedule(
        id=uuid.uuid4(),
        organization_id=asset.organization_id,
        asset_id=asset.id,
        title="Monthly check",
        interval_unit=PreventiveIntervalUnit.monthly.value,
        interval_value=1,
        next_due_date=now + timedelta(days=5),
        is_active=True,
        created_by_user_id=uuid.uuid4(),
        created_at=now,
        updated_at=now,
    )
    session = MagicMock()
    session.exec.return_value.all.side_effect = [[], [], [sched]]
    with patch(
        "app.services.readiness.get_asset_compliance_facts",
        return_value=_empty_facts(asset.id),
    ):
        res = evaluate_asset_readiness(session, asset.organization_id, asset, now=now)
    assert res.state == ReadinessState.attention_required
    assert len(res.warnings) == 1


def test_assessed_clean_asset_is_ready() -> None:
    now = datetime.now(UTC)
    asset = _make_asset()
    insp = Inspection(
        id=uuid.uuid4(),
        organization_id=asset.organization_id,
        asset_id=asset.id,
        title="Annual safety",
        outcome=InspectionOutcome.pass_.value,
        created_by_user_id=uuid.uuid4(),
        created_at=now,
        updated_at=now,
    )
    session = MagicMock()
    session.exec.return_value.all.side_effect = [[], [insp], []]
    with patch(
        "app.services.readiness.get_asset_compliance_facts",
        return_value=_empty_facts(asset.id),
    ):
        res = evaluate_asset_readiness(session, asset.organization_id, asset, now=now)
    assert res.state == ReadinessState.ready
    assert res.blockers == []
    assert res.warnings == []


def test_failed_inspection_with_unverified_work_order_remains_blocker() -> None:
    now = datetime.now(UTC)
    asset = _make_asset()
    wo_id = uuid.uuid4()
    insp = Inspection(
        id=uuid.uuid4(),
        organization_id=asset.organization_id,
        asset_id=asset.id,
        title="Safety interlock check",
        outcome=InspectionOutcome.fail.value,
        linked_work_order_id=wo_id,
        created_by_user_id=uuid.uuid4(),
        created_at=now,
        updated_at=now,
    )
    unverified_wo = WorkOrder(
        id=wo_id,
        organization_id=asset.organization_id,
        asset_id=asset.id,
        wo_number="WO-0099",
        title="Fix interlock",
        description="Pending verification",
        priority=WorkOrderPriority.high.value,
        status=WorkOrderStatus.resolved.value,
        created_by_user_id=uuid.uuid4(),
        created_at=now,
        updated_at=now,
    )
    session = MagicMock()
    session.exec.return_value.all.side_effect = [[unverified_wo], [insp], []]
    with patch(
        "app.services.readiness.get_asset_compliance_facts",
        return_value=_empty_facts(asset.id),
    ):
        res = evaluate_asset_readiness(session, asset.organization_id, asset, now=now)
    assert res.state == ReadinessState.not_ready
    assert len(res.blockers) == 1
    assert res.blockers[0].record_type == "inspection"


def test_in_maintenance_without_work_order_is_blocker() -> None:
    now = datetime.now(UTC)
    asset = _make_asset(status=AssetStatus.in_maintenance)
    session = MagicMock()
    session.exec.return_value.all.side_effect = [[], [], []]
    with patch(
        "app.services.readiness.get_asset_compliance_facts",
        return_value=_empty_facts(asset.id),
    ):
        res = evaluate_asset_readiness(session, asset.organization_id, asset, now=now)
    assert res.state == ReadinessState.not_ready
    assert any(b.record_type == "asset" for b in res.blockers)


def test_multiple_blockers_keep_not_ready_when_one_cleared() -> None:
    now = datetime.now(UTC)
    asset = _make_asset(criticality=AssetCriticality.critical)
    facts = AssetComplianceFacts(
        asset_id=asset.id,
        missing_mandatory_ids=[uuid.uuid4()],
        expired_mandatory_ids=[],
        unverified_or_rejected_mandatory_ids=[],
        expiring_soon_ids=[],
        valid_verified_ids=[],
    )
    session = MagicMock()
    # No open WOs, no failed inspections, no overdue schedules, but missing mandatory compliance
    session.exec.return_value.all.side_effect = [[], [], []]
    with patch(
        "app.services.readiness.get_asset_compliance_facts",
        return_value=facts,
    ):
        res = evaluate_asset_readiness(session, asset.organization_id, asset, now=now)
    assert res.state == ReadinessState.not_ready
    assert len(res.blockers) == 1


CLOCK = datetime(2026, 12, 31, 23, 30, tzinfo=UTC)


@pytest.mark.parametrize(
    ("delta", "expected"),
    [
        (timedelta(microseconds=-1), "not_ready"),
        (timedelta(), "attention_required"),
        (timedelta(minutes=15), "attention_required"),
        *[(timedelta(days=d), "attention_required") for d in (7, 10, 14)],
        (timedelta(days=14, microseconds=1), "ready"),
        (timedelta(days=15), "ready"),
    ],
)
def test_due_instant(delta: timedelta, expected: str) -> None:
    a = _make_asset(criticality=AssetCriticality.low)
    due = CLOCK + delta
    for stamp in (
        due.replace(tzinfo=None),
        due.astimezone(timezone(timedelta(hours=5, minutes=30))),
    ):
        pm = PreventiveSchedule(
            organization_id=a.organization_id,
            asset_id=a.id,
            created_by_user_id=a.created_by_user_id,
            title="Safety check",
            next_due_date=stamp,
        )
        records = ReadinessRecords(_empty_facts(a.id), schedules=[pm])
        assert assess(a, records, CLOCK).state == expected


@pytest.mark.parametrize("status", ["open", "in_progress", "on_hold"])
@pytest.mark.parametrize("priority", list(WorkOrderPriority))
@pytest.mark.parametrize("lifecycle", [AssetStatus.active, AssetStatus.in_maintenance])
def test_work_severity(
    status: str, priority: WorkOrderPriority, lifecycle: AssetStatus
) -> None:
    a = _make_asset(status=lifecycle)
    order = WorkOrder(
        organization_id=a.organization_id,
        asset_id=a.id,
        created_by_user_id=a.created_by_user_id,
        description="Repair equipment",
        title="Repair",
        wo_number="WO",
        priority=priority.value,
        status=status,
    )
    result = assess(a, ReadinessRecords(_empty_facts(a.id), orders=[order]), CLOCK)
    blocking = lifecycle == AssetStatus.in_maintenance or priority in (
        "high",
        "critical",
    )
    assert result.state == ("not_ready" if blocking else "attention_required")
    assert (result.blockers + result.warnings)[0].record_id == order.id


def test_resolved_is_inactive_but_cannot_clear_failure() -> None:
    a = _make_asset()
    order = WorkOrder(
        organization_id=a.organization_id,
        asset_id=a.id,
        created_by_user_id=a.created_by_user_id,
        description="Repair equipment",
        title="Repair",
        wo_number="WO",
        priority="critical",
        status="resolved",
    )
    records = ReadinessRecords(_empty_facts(a.id), orders=[order], passed=1)
    assert assess(a, records, CLOCK).state == "ready"
    records.failures.append(
        Inspection(
            organization_id=a.organization_id,
            asset_id=a.id,
            created_by_user_id=a.created_by_user_id,
            title="Failure",
            linked_work_order_id=order.id,
            outcome="fail",
        )
    )
    assert assess(a, records, CLOCK).state == "not_ready"
    order.status = "verified"
    assert assess(a, records, CLOCK).state == "ready"
    a.status = "in_maintenance"
    assert assess(a, records, CLOCK).state == "not_ready"
