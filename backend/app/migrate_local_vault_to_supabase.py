"""Idempotent migration of local private_vault files to private Supabase Storage.

Usage (after setting SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, SUPABASE_STORAGE_BUCKET):
    uv run --directory backend python -m app.migrate_local_vault_to_supabase
"""

import logging
import os

import httpx
from sqlmodel import Session, select

from app.core.db import engine
from app.models import DocumentVersion
from app.services.storage import _LOCAL_VAULT_ROOT

logging.basicConfig(level=logging.INFO)
logger = logging.getLogger(__name__)


def migrate_local_vault() -> None:
    url = os.environ.get("SUPABASE_URL", "").strip().rstrip("/")
    key = (
        os.environ.get("SUPABASE_SECRET_KEY", "").strip()
        or os.environ.get("SUPABASE_SERVICE_ROLE_KEY", "").strip()
    )
    bucket = os.environ.get("SUPABASE_STORAGE_BUCKET", "").strip()
    if not (url and key and bucket):
        raise RuntimeError(
            "SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, and SUPABASE_STORAGE_BUCKET must be set."
        )

    migrated = 0
    with Session(engine) as session:
        versions = session.exec(select(DocumentVersion)).all()
        for ver in versions:
            local_file = (_LOCAL_VAULT_ROOT / ver.storage_key).resolve()
            if not local_file.is_file():
                continue

            data = local_file.read_bytes()
            up = httpx.post(
                f"{url}/storage/v1/object/{bucket}/{ver.storage_key}",
                headers={
                    "Authorization": f"Bearer {key}",
                    "apikey": key,
                    "Content-Type": ver.mime_type,
                    "x-upsert": "true",
                },
                content=data,
                timeout=20.0,
            )
            up.raise_for_status()

            chk = httpx.get(
                f"{url}/storage/v1/object/authenticated/{bucket}/{ver.storage_key}",
                headers={"Authorization": f"Bearer {key}", "apikey": key},
                timeout=20.0,
            )
            chk.raise_for_status()
            if chk.content != data:
                raise RuntimeError(
                    f"Integrity mismatch for version {ver.id} ({ver.storage_key})"
                )
            migrated += 1

    logger.info(
        "Verified and migrated %d local vault objects to Supabase Storage.",
        migrated,
    )


if __name__ == "__main__":
    migrate_local_vault()
