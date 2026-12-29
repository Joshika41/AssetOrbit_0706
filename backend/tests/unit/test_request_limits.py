from unittest.mock import patch

import pytest
from fastapi import HTTPException, Request

from app.core.config import settings
from app.services.request_limits import RateLimit, limit_auth


def test_rate_window_expiration_and_separate_keys() -> None:
    with patch("app.services.request_limits.monotonic", side_effect=[0, 1, 2, 3, 61]):
        limit = RateLimit(2)
        assert limit.allow("first")
        assert limit.allow("first")
        assert not limit.allow("first")
        assert limit.allow("other")
        assert limit.allow("first")


def test_public_auth_returns_retry_after() -> None:
    request = Request({"type": "http", "client": ("127.0.0.1", 1000), "headers": []})
    check = limit_auth(1)
    with patch.object(settings, "FASTAPI_ENV", None):
        check(request)
        with pytest.raises(HTTPException) as raised:
            check(request)
    assert raised.value.status_code == 429
    assert raised.value.headers == {"Retry-After": "60"}
