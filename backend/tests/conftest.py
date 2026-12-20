import os
from collections.abc import Generator

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlmodel import Session, delete

from app.api.deps import get_db
from app.core.config import settings
from app.core.db import init_db
from app.main import app
from app.models import (
    Department,
    Item,
    Organization,
    OrganizationMember,
    Site,
    User,
)
from tests.utils.user import authentication_token_from_email
from tests.utils.utils import get_superuser_token_headers


def _normalize_pg_url(url: str) -> str:
    for scheme in ("postgres://", "postgresql://"):
        if url.startswith(scheme):
            return url.replace(scheme, "postgresql+psycopg://", 1)
    return url


def _get_isolated_test_engine():
    """Fail fast unless TEST_DATABASE_URL points to a separate PostgreSQL DB."""
    test_db_url = os.environ.get("TEST_DATABASE_URL", "").strip()
    if not test_db_url:
        pytest.skip(
            "TEST_DATABASE_URL is not configured. Refusing to run "
            "database-mutating tests against the development database."
        )

    normalized_test = _normalize_pg_url(test_db_url)
    normalized_dev = _normalize_pg_url(str(settings.DATABASE_URL))
    if normalized_test == normalized_dev:
        raise RuntimeError(
            "SAFETY STOP: TEST_DATABASE_URL matches DATABASE_URL. "
            "Provide a genuinely separate PostgreSQL database for tests."
        )

    return create_engine(normalized_test)


@pytest.fixture(scope="session")
def test_engine():
    engine = _get_isolated_test_engine()
    yield engine
    engine.dispose()


@pytest.fixture(scope="session")
def db(test_engine) -> Generator[Session]:
    with Session(test_engine) as session:
        init_db(session)
        yield session
        session.execute(delete(OrganizationMember))
        session.execute(delete(Department))
        session.execute(delete(Site))
        session.execute(delete(Organization))
        session.execute(delete(Item))
        session.execute(delete(User))
        session.commit()


@pytest.fixture(scope="module")
def client(test_engine) -> Generator[TestClient]:
    def _override_get_db() -> Generator[Session]:
        with Session(test_engine) as session:
            yield session

    app.dependency_overrides[get_db] = _override_get_db
    with TestClient(app) as c:
        yield c
    app.dependency_overrides.clear()


@pytest.fixture(scope="module")
def superuser_token_headers(client: TestClient) -> dict[str, str]:
    return get_superuser_token_headers(client)


@pytest.fixture(scope="module")
def normal_user_token_headers(
    client: TestClient, db: Session
) -> dict[str, str]:
    return authentication_token_from_email(
        client=client, email=settings.EMAIL_TEST_USER, db=db
    )
