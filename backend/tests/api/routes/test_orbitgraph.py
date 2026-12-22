from uuid import uuid4

from fastapi.testclient import TestClient
from sqlmodel import Session

from app.core.config import settings
from app.models import Asset, Department, Organization, OrganizationMember
from tests.api.routes.test_organizations_isolation import _create_user_and_headers


def test_graph_boundaries_and_paths(client: TestClient, db: Session) -> None:
    user, auth = _create_user_and_headers(client, db, f"{uuid4()}@example.com")
    org, other = [
        Organization(name="Test", slug=str(uuid4()), created_by_user_id=user.id)
        for _ in range(2)
    ]
    db.add_all([org, other])
    db.flush()
    dept = Department(organization_id=org.id, name="Works", code="W")
    db.add(dept)
    db.flush()
    member = OrganizationMember(
        organization_id=org.id,
        user_id=user.id,
        role="asset_manager",
        department_id=dept.id,
    )
    db.add(member)
    assets = [
        Asset(
            organization_id=other.id if i == 3 else org.id,
            asset_code=str(i),
            name=f"Unit {i}",
            created_by_user_id=user.id,
            department_id=dept.id if i in (0, 2) else None,
        )
        for i in range(4)
    ]
    db.add_all(assets)
    db.commit()
    a, b, c, outside = [str(asset.id) for asset in assets]
    url = f"{settings.API_V1_STR}/organizations/{org.id}/dependencies"
    focus = f"{url}?asset_id={a}"
    data = {
        "source_id": a,
        "target_id": b,
        "description": "Pump feed",
        "kind": "Power",
        "evidence": "Line 3",
    }
    assert client.get(url).status_code == 401
    assert (
        client.get(url.replace(str(org.id), str(other.id)), headers=auth).status_code
        == 404
    )
    assert client.get(f"{url}?asset_id={outside}", headers=auth).status_code == 404
    invalid: list[tuple[dict[str, object], int]] = [
        ({"target_id": outside}, 404),
        ({"target_id": a}, 422),
        ({"description": "  "}, 422),
        ({"synthetic": True}, 422),
    ]
    for changes, status in invalid:
        assert (
            client.post(url, headers=auth, json={**data, **changes}).status_code
            == status
        )
    first = client.post(url, headers=auth, json=data)
    assert first.status_code == 201
    assert first.json()["created_by"] == str(user.id)
    item = url + "/" + first.json()["id"]
    assert client.post(url, headers=auth, json=data).status_code == 409
    assert (
        client.put(item, headers=auth, json={**data, "source_id": outside}).status_code
        == 404
    )
    assert (
        client.put(item, headers=auth, json={**data, "description": "Updated"}).json()[
            "description"
        ]
        == "Updated"
    )
    for source, target in [(b, c), (c, a)]:
        assert (
            client.post(
                url,
                headers=auth,
                json={**data, "source_id": source, "target_id": target},
            ).status_code
            == 201
        )
    graph = client.get(focus, headers=auth).json()
    assert graph["downstream"]["cycle"]
    assert [(s["asset_id"], s["distance"]) for s in graph["downstream"]["steps"]] == [
        (b, 1),
        (c, 2),
    ]
    assert [s["asset_id"] for s in graph["upstream"]["steps"]] == [c, b]
    for role in ["auditor", "technician", "department_manager"]:
        member.role = role
        db.commit()
        assert client.delete(item, headers=auth).status_code == 403
        assert client.put(item, headers=auth, json=data).status_code == 403
        assert client.post(url, headers=auth, json=data).status_code == 403
    scoped = client.get(focus, headers=auth)
    assert b not in scoped.text
    assert scoped.json()["downstream"] == {"steps": [], "cycle": False}
    assert len(scoped.json()["edges"]) == 1
    assert client.get(f"{url}?asset_id={b}", headers=auth).status_code == 404
    member.department_id = None
    db.commit()
    assert client.get(url, headers=auth).status_code == 404
    member.role = "admin"
    db.commit()
    assert client.delete(item, headers=auth).status_code == 204
    assert client.delete(item, headers=auth).status_code == 404
    assert client.get(focus, headers=auth).json()["downstream"]["steps"] == []
