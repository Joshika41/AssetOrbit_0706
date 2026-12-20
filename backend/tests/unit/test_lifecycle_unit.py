"""Non-mutating unit tests for Phase 3 lifecycle state machines and recurrence."""

from datetime import UTC, datetime

import pytest
from fastapi import HTTPException

from app.models import PreventiveIntervalUnit, WorkOrderStatus
from app.services.lifecycle import (
    compute_next_due_date,
    validate_work_order_transition,
)


def test_compute_next_due_date_intervals() -> None:
    base = datetime(2026, 1, 31, 9, 0, tzinfo=UTC)
    assert compute_next_due_date(base, PreventiveIntervalUnit.daily, 5).day == 5
    assert (
        compute_next_due_date(base, PreventiveIntervalUnit.weekly, 2)
        - base
    ).days == 14
    # End-of-month clamping: Jan 31 + 1 month -> Feb 28
    next_month = compute_next_due_date(base, PreventiveIntervalUnit.monthly, 1)
    assert (next_month.year, next_month.month, next_month.day) == (2026, 2, 28)
    assert (
        compute_next_due_date(base, PreventiveIntervalUnit.custom_days, 45)
        - base
    ).days == 45


def test_work_order_valid_transitions() -> None:
    validate_work_order_transition(
        WorkOrderStatus.open, WorkOrderStatus.in_progress, None
    )
    validate_work_order_transition(
        WorkOrderStatus.in_progress, WorkOrderStatus.resolved, None
    )
    validate_work_order_transition(
        WorkOrderStatus.resolved, WorkOrderStatus.verified, None
    )
    validate_work_order_transition(
        WorkOrderStatus.verified,
        WorkOrderStatus.in_progress,
        "Recurrent fault observed",
    )


def test_work_order_invalid_transition_rejected() -> None:
    with pytest.raises(HTTPException) as exc:
        validate_work_order_transition(
            WorkOrderStatus.open, WorkOrderStatus.verified, None
        )
    assert exc.value.status_code == 400


def test_work_order_reopen_requires_reason() -> None:
    with pytest.raises(HTTPException) as exc:
        validate_work_order_transition(
            WorkOrderStatus.resolved, WorkOrderStatus.in_progress, "   "
        )
    assert exc.value.status_code == 400
