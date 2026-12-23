"""Read-only prioritization of scoped policy findings. No independent readiness rules."""

from datetime import UTC, datetime, timedelta
from uuid import UUID

from sqlmodel import Session

from app.models import (
    ActionPriority,
    Asset,
    AssetCriticality,
    RecommendedAction,
    WorkOrderPriority,
)
from app.services.compliance import compliance_facts, load_compliance_batch
from app.services.orbitgraph import adjacency, traverse, visible_edges
from app.services.orbitsim import choices
from app.services.readiness import assess, load_records


def deadline(due: datetime | None, now: datetime) -> str:
    if due is None:
        return "unknown"
    if due < now:
        return "overdue"
    if due <= now + timedelta(hours=72):
        return "urgent"
    return "upcoming"


def rank(
    blocker: bool,
    criticality: AssetCriticality,
    work: WorkOrderPriority | None,
    kind: str,
    due: datetime | None,
    now: datetime,
    exposed: int,
) -> tuple[ActionPriority, str]:
    timing = deadline(due, now)
    reasons = ["Readiness blocker" if blocker else "Readiness warning"]
    if work:
        reasons.append(f"{work.value} priority work order")
    if kind == "inspection":
        reasons.append("failed inspection")
    reasons.append(f"{criticality.value} asset criticality")
    if timing == "overdue" and due:
        days = (now - due).days
        reasons.append(f"{days}d overdue" if days else "overdue by less than a day")
    elif timing == "urgent":
        reasons.append("due within 72 hours")
    elif timing == "unknown":
        reasons.append("deadline unknown")
    else:
        reasons.append("due beyond 72 hours")
    if exposed:
        reasons.append(f"{exposed} potentially exposed downstream")
    important = criticality in (AssetCriticality.critical, AssetCriticality.high)
    if blocker:
        critical = (
            work in (WorkOrderPriority.critical, WorkOrderPriority.high)
            or criticality == AssetCriticality.critical
            or kind == "inspection"
            or (due is not None and now - due >= timedelta(days=7))
            or (important and exposed > 0)
        )
        priority = ActionPriority.critical if critical else ActionPriority.high
    else:
        low = (
            timing == "upcoming"
            and not important
            and not exposed
            and work in (None, WorkOrderPriority.low)
        )
        priority = ActionPriority.low if low else ActionPriority.medium
    return priority, ", ".join(reasons) + "."


_ORDER = {"critical": 0, "high": 1, "medium": 2, "low": 3}
_TIME = {"overdue": 0, "urgent": 1, "unknown": 2, "upcoming": 3}


def sort_key(
    item: RecommendedAction,
) -> tuple[int, int, int, int, float, int, str, UUID, str, UUID]:
    return (
        _ORDER[item.priority],
        _ORDER[item.work_priority] if item.work_priority else 2,
        _ORDER[item.asset_criticality],
        _TIME[item.deadline_status],
        item.due_date.timestamp() if item.due_date else float("inf"),
        -(item.direct + item.indirect),
        item.asset_code,
        item.asset_id,
        item.record_type,
        item.record_id,
    )


def prioritize(
    session: Session, org: UUID, assets: list[Asset], now: datetime
) -> list[RecommendedAction]:
    if not assets:
        return []
    evidence = load_compliance_batch(session, org, assets)
    facts = {
        key: compliance_facts(key, reqs, docs, now)
        for key, (reqs, docs) in evidence.items()
    }
    records = load_records(session, org, facts)
    downstream = adjacency(visible_edges(session, org, set(records)), upstream=False)
    items: dict[tuple[UUID, str, UUID], RecommendedAction] = {}
    for asset in assets:
        data = records[asset.id]
        result = assess(asset, data, now)
        findings = result.blockers + result.warnings
        if not findings:
            continue
        steps = traverse(asset.id, downstream).steps
        direct = sum(s.distance == 1 for s in steps)
        reqs, docs = evidence[asset.id]
        titles = {r.id: r.title for r in reqs}
        options = {o.record_id: o.key for o in choices(asset, data, reqs, docs, result)}
        orders = {w.id: w for w in data.orders}
        linked = {i.id: i.linked_work_order_id for i in data.failures}
        resolved = [w.id for w in data.orders if w.status == "resolved"]
        for f in findings:
            source = f.record_id
            due = f.due_date
            title = f.title
            action = f.recommended_action
            work = None
            if f.record_type == "work_order":
                work = WorkOrderPriority(orders[source].priority)
                action = f"Review {work.value} priority work order"
            elif f.record_type == "inspection":
                # completed_at is an observation time, never a deadline.
                due = None
                action = "Investigate failed inspection"
                source = linked[source] or source
                if source in resolved:
                    action = "Verify completed corrective work"
            elif f.record_type == "asset":
                if len(resolved) == 1:
                    source = resolved[0]
                    action = "Review completed work for verification"
            elif f.record_type == "preventive_schedule":
                action = (
                    "Arrange overdue maintenance"
                    if f.severity == "blocker"
                    else "Plan upcoming maintenance"
                )
            elif f.record_type == "compliance_requirement":
                title = f"{f.title} · {titles[source]}"
                doc = docs.get(source)
                if doc:
                    due = doc.expiry_date
                    source = doc.id
            if due and due.tzinfo is None:
                due = due.replace(tzinfo=UTC)
            tier, reason = rank(
                f.severity == "blocker",
                f.asset_criticality,
                work,
                f.record_type,
                due,
                now,
                len(steps),
            )
            items[asset.id, f.record_type, f.record_id] = (
                RecommendedAction.model_validate(
                    {
                        **f.model_dump(),
                        "title": title,
                        "recommended_action": action,
                        "due_date": due,
                        "priority": tier,
                        "work_priority": work,
                        "readiness": result.state,
                        "reason": reason,
                        "deadline_status": deadline(due, now),
                        "direct": direct,
                        "indirect": len(steps) - direct,
                        "intervention": options.get(source),
                    }
                )
            )
    return sorted(items.values(), key=sort_key)
