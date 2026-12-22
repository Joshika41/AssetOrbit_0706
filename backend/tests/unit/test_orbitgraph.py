from uuid import UUID, uuid4

from app.models import AssetDependency
from app.services.orbitgraph import explore


def test_diamond_and_disconnected_cycle() -> None:
    a, b, c, d, e, f = [UUID(int=i) for i in range(6)]
    org = uuid4()
    edges = [
        AssetDependency(
            source_id=x,
            target_id=y,
            organization_id=org,
            kind="Air",
            description="test",
        )
        for x, y in [(a, c), (a, b), (b, d), (c, d), (e, f), (f, e)]
    ]
    result = explore(a, edges, upstream=False)
    assert result == explore(a, edges[::-1], upstream=False)
    assert not result.cycle
    assert [s.asset_id for s in result.steps] == [b, c, d]
    assert result.steps[-1].edge_id == edges[2].id
    assert explore(e, edges, upstream=True).cycle
    assert not explore(d, edges, upstream=False).steps
