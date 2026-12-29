"""Secure private document & asset photo storage (Supabase Storage + local fallback)."""

import os
import uuid
from pathlib import Path

import httpx
from fastapi import HTTPException, status

from app.core.config import settings

MAX_UPLOAD_BYTES = 10 * 1024 * 1024  # 10 MB

ALLOWED_DOC_MIMES: dict[str, str] = {
    "application/pdf": ".pdf",
    "image/png": ".png",
    "image/jpeg": ".jpg",
    "image/webp": ".webp",
}

ALLOWED_PHOTO_MIMES: dict[str, str] = {
    "image/png": ".png",
    "image/jpeg": ".jpg",
    "image/webp": ".webp",
}

_LOCAL_VAULT_ROOT = (
    Path(__file__).resolve().parent.parent.parent / "private_vault"
)


def validate_file_content(
    data: bytes,
    content_type: str | None,
    allowed_mimes: dict[str, str],
) -> tuple[str, str]:
    """Validate file size, MIME type, and magic bytes."""
    if not data:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Uploaded file is empty",
        )
    if len(data) > MAX_UPLOAD_BYTES:
        raise HTTPException(
            status_code=status.HTTP_413_REQUEST_ENTITY_TOO_LARGE,
            detail="File exceeds 10 MB maximum size",
        )
    mime = (content_type or "").split(";")[0].strip().lower()
    if mime not in allowed_mimes:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Unsupported file type: {mime or 'unknown'}",
        )

    # Magic-byte verification
    if mime == "application/pdf" and not data.startswith(b"%PDF-"):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Invalid PDF file content",
        )
    if mime == "image/png" and not data.startswith(b"\x89PNG\r\n\x1a\n"):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Invalid PNG image content",
        )
    if mime == "image/jpeg" and not data.startswith(b"\xff\xd8\xff"):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Invalid JPEG image content",
        )
    if mime == "image/webp" and not (
        data.startswith(b"RIFF") and data[8:12] == b"WEBP"
    ):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Invalid WebP image content",
        )

    return mime, allowed_mimes[mime]


def _supabase_config() -> tuple[str, str, str] | None:
    url = os.environ.get("SUPABASE_URL", "").strip().rstrip("/")
    key = (
        os.environ.get("SUPABASE_SECRET_KEY", "").strip()
        or os.environ.get("SUPABASE_SERVICE_ROLE_KEY", "").strip()
    )
    bucket = os.environ.get("SUPABASE_STORAGE_BUCKET", "").strip()
    if url and key and bucket:
        return url, key, bucket
    if settings.FASTAPI_ENV != "development":
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Private Supabase Storage is not configured for production",
        )
    return None


def build_org_storage_key(
    organization_id: uuid.UUID,
    folder: str,
    entity_id: uuid.UUID,
    ext: str,
) -> str:
    """Generate a safe, organization-scoped storage key with no user-supplied path."""
    return f"{organization_id}/{folder}/{entity_id}/{uuid.uuid4().hex}{ext}"


def upload_private_bytes(
    storage_key: str, data: bytes, mime_type: str
) -> None:
    """Upload bytes to private Supabase Storage or local private vault."""
    cfg = _supabase_config()
    if cfg:
        url, key, bucket = cfg
        try:
            resp = httpx.post(
                f"{url}/storage/v1/object/{bucket}/{storage_key}",
                headers={
                    "Authorization": f"Bearer {key}",
                    "apikey": key,
                    "Content-Type": mime_type,
                    "x-upsert": "false",
                },
                content=data,
                timeout=20.0,
            )
        except httpx.RequestError:
            raise HTTPException(502, "Private storage is temporarily unavailable") from None
        if resp.status_code not in {200, 201}:
            raise HTTPException(
                status_code=status.HTTP_502_BAD_GATEWAY,
                detail="Failed to store file in private storage",
            )
        return

    dest = (_LOCAL_VAULT_ROOT / storage_key).resolve()
    if not dest.is_relative_to(_LOCAL_VAULT_ROOT.resolve()):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Invalid storage key",
        )
    dest.parent.mkdir(parents=True, exist_ok=True)
    dest.write_bytes(data)


def download_private_bytes(storage_key: str) -> bytes:
    """Download bytes from private Supabase Storage or local private vault."""
    cfg = _supabase_config()
    if cfg:
        url, key, bucket = cfg
        try:
            resp = httpx.get(
                f"{url}/storage/v1/object/authenticated/{bucket}/{storage_key}",
                headers={"Authorization": f"Bearer {key}", "apikey": key},
                timeout=20.0,
            )
        except httpx.RequestError:
            raise HTTPException(502, "Private storage is temporarily unavailable") from None
        if resp.status_code == 404:
            raise HTTPException(404, "Stored file not found")
        if resp.status_code != 200:
            raise HTTPException(502, "Private storage is temporarily unavailable")
        return resp.content

    src = (_LOCAL_VAULT_ROOT / storage_key).resolve()
    if not src.is_relative_to(_LOCAL_VAULT_ROOT.resolve()) or not src.is_file():
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Stored file not found",
        )
    return src.read_bytes()


def delete_private_bytes(storage_key: str) -> None:
    """Best-effort cleanup of incomplete uploads."""
    cfg = _supabase_config()
    if cfg:
        url, key, bucket = cfg
        try:
            httpx.delete(
                f"{url}/storage/v1/object/{bucket}/{storage_key}",
                headers={"Authorization": f"Bearer {key}", "apikey": key},
                timeout=10.0,
            )
        except httpx.RequestError:
            return
        return

    src = (_LOCAL_VAULT_ROOT / storage_key).resolve()
    if src.is_relative_to(_LOCAL_VAULT_ROOT.resolve()) and src.is_file():
        src.unlink(missing_ok=True)
