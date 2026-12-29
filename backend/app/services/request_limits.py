"""Bound expensive requests on the single-worker demonstration service."""

from collections.abc import Callable
from dataclasses import dataclass
from threading import Lock
from time import monotonic

from fastapi import HTTPException, Request

from app.core.config import settings


@dataclass
class Window:
    ends_at: float
    count: int = 0


class RateLimit:
    def __init__(self, attempts: int, seconds: int = 60) -> None:
        self.attempts = attempts
        self.seconds = seconds
        self.windows: dict[str, Window] = {}
        self.lock = Lock()

    def allow(self, key: str) -> bool:
        with self.lock:
            now = monotonic()
            window = self.windows.get(key)
            if window is None or window.ends_at <= now:
                if len(self.windows) >= 4096:
                    self.windows = {
                        k: v for k, v in self.windows.items() if v.ends_at > now
                    }
                    if len(self.windows) >= 4096:
                        return False
                window = self.windows[key] = Window(now + self.seconds)
            if window.count >= self.attempts:
                return False
            window.count += 1
            return True


def limit_auth(attempts: int) -> Callable[[Request], None]:
    limiter = RateLimit(attempts)

    def check(request: Request) -> None:
        if settings.FASTAPI_ENV == "development":
            return
        # Use the ASGI peer supplied by the server. Never parse client headers.
        key = request.client.host if request.client else "unknown"
        if not limiter.allow(key):
            raise HTTPException(
                429, "Too many requests. Try again shortly.", {"Retry-After": "60"}
            )

    return check
