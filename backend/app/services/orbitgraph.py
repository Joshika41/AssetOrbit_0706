"""Shortest recorded paths. Only pass edges visible to the caller."""

from collections import defaultdict, deque
from graphlib import CycleError, TopologicalSorter
from uuid import UUID

from pydantic import BaseModel
from sqlmodel import Session, col, select

from app.models import AssetDependency


class Step(BaseModel):
    asset_id: UUID
    edge_id: UUID
    distance: int


class Reach(BaseModel):
    steps: list[Step]
    cycle: bool


def visible_edges(
    session: Session, org: UUID, visible: set[UUID]
) -> list[AssetDependency]:
    return [
        e
        for e in session.exec(
            select(AssetDependency)
            .where(AssetDependency.organization_id == org)
            .order_by(col(AssetDependency.id))
        )
        if e.source_id in visible and e.target_id in visible
    ]


Adjacency = dict[UUID, list[tuple[UUID, UUID]]]


def adjacency(edges: list[AssetDependency], *, upstream: bool) -> Adjacency:
    adjacent: dict[UUID, list[tuple[UUID, UUID]]] = defaultdict(list)
    for edge in edges:
        start, end = edge.source_id, edge.target_id
        if upstream:
            start, end = end, start
        adjacent[start].append((end, edge.id))

    return adjacent


def explore(root: UUID, edges: list[AssetDependency], *, upstream: bool) -> Reach:
    return traverse(root, adjacency(edges, upstream=upstream))


def traverse(root: UUID, adjacent: Adjacency) -> Reach:
    # One predecessor per asset keeps even long chains linear in memory.
    seen = {root}
    queue = deque([(root, 0)])
    steps: list[Step] = []
    topology: TopologicalSorter[UUID] = TopologicalSorter()
    while queue:
        current, depth = queue.popleft()
        for other, edge_id in sorted(adjacent.get(current, [])):
            topology.add(other, current)
            if other not in seen:
                seen.add(other)
                queue.append((other, depth + 1))
                steps.append(Step(asset_id=other, edge_id=edge_id, distance=depth + 1))
    try:
        topology.prepare()
    except CycleError:
        return Reach(steps=steps, cycle=True)
    return Reach(steps=steps, cycle=False)


def downstream_counts(root: UUID, adjacent: Adjacency) -> tuple[int, int]:
    """Count distinct downstream equipment without building path or cycle metadata."""
    direct = {other for other, _ in adjacent.get(root, []) if other != root}
    seen = direct | {root}
    pending = list(direct)
    while pending:
        for other, _ in adjacent.get(pending.pop(), []):
            if other not in seen:
                seen.add(other)
                pending.append(other)
    return len(direct), len(seen) - len(direct) - 1
