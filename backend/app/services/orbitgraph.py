"""Shortest recorded paths. Only pass edges visible to the caller."""

from collections import defaultdict, deque
from graphlib import CycleError, TopologicalSorter
from uuid import UUID

from pydantic import BaseModel

from app.models import AssetDependency


class Step(BaseModel):
    asset_id: UUID
    edge_id: UUID
    distance: int


class Reach(BaseModel):
    steps: list[Step]
    cycle: bool


def explore(root: UUID, edges: list[AssetDependency], *, upstream: bool) -> Reach:
    adjacent: dict[UUID, list[tuple[UUID, UUID]]] = defaultdict(list)
    for edge in edges:
        start, end = edge.source_id, edge.target_id
        if upstream:
            start, end = end, start
        adjacent[start].append((end, edge.id))

    # One predecessor per asset keeps even long chains linear in memory.
    seen = {root}
    queue = deque([(root, 0)])
    steps: list[Step] = []
    topology: TopologicalSorter[UUID] = TopologicalSorter()
    while queue:
        current, depth = queue.popleft()
        for other, edge_id in sorted(adjacent[current]):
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
