"""Bound request bodies before the multipart parser can spool oversized files."""

from fastapi import HTTPException
from starlette.requests import Request
from starlette.responses import JSONResponse
from starlette.types import ASGIApp, Message, Receive, Scope, Send

from app.core.config import settings
from app.services.storage import MAX_UPLOAD_BYTES


class BodyLimits:
    def __init__(self, app: ASGIApp) -> None:
        self.app = app

    async def __call__(self, scope: Scope, receive: Receive, send: Send) -> None:
        if scope["type"] != "http" or scope["method"] != "POST":
            await self.app(scope, receive, send)
            return
        path = scope["path"].rstrip("/")
        prefix = settings.API_V1_STR
        if path.startswith(prefix + "/organizations/") and path.endswith(
            ("/documents", "/renew", "/photo")
        ):
            maximum = (
                MAX_UPLOAD_BYTES + 256 * 1024
            )  # Multipart headers and associated metadata.
        elif path in {
            prefix + "/login/access-token",
            prefix + "/reset-password",
            prefix + "/users/signup",
        }:
            maximum = 16 * 1024
        else:
            await self.app(scope, receive, send)
            return

        detail = "Request body exceeds the permitted size"
        length = Request(scope).headers.get("content-length")
        if length is not None and (
            not length.isdecimal() or len(length) > 10 or int(length) > maximum
        ):
            await JSONResponse({"detail": detail}, status_code=413)(
                scope, receive, send
            )
            return

        received = 0

        async def limited_receive() -> Message:
            nonlocal received
            message = await receive()
            if message["type"] == "http.request":
                received += len(message.get("body", b""))
                if received > maximum:
                    raise HTTPException(413, detail)
            return message

        await self.app(scope, limited_receive, send)
