"""Internal entry point for test_postgres.py --demo."""

import asyncio
import os
from datetime import UTC, datetime, timedelta
from pathlib import Path

import uvicorn
from sqlmodel import Session, select

from app.core.db import engine, init_db
from app.models import (
    Asset,
    AssetDependency,
    ComplianceRequirement,
    Organization,
    PreventiveSchedule,
    WorkOrder,
)
from app.seed_demo import seed_demo_data
from app.services import storage


def main() -> None:
    if (
        engine.url.host != "127.0.0.1"
        or engine.url.database != "postgres"
        or os.environ["DATABASE_URL"] != os.environ["TEST_DATABASE_URL"]
        or not Path("../pg/postmaster.pid").is_file()
    ):
        raise RuntimeError("Use test_postgres.py --demo")
    storage._LOCAL_VAULT_ROOT = Path.cwd() / "vault"
    with Session(engine) as session:
        init_db(session)
        seed_demo_data(session)
        org = session.exec(
            select(Organization).where(Organization.slug == "northstar-facilities")
        ).one()
        assets = {
            a.asset_code[4:]: a.id
            for a in session.exec(select(Asset).where(Asset.organization_id == org.id))
        }
        # Only the disposable demo receives this linked, multi-blocker scenario.
        session.add(
            WorkOrder(
                organization_id=org.id,
                asset_id=assets["ELC-001"],
                wo_number="SIM-001",
                title="Replace damaged breaker interlock",
                description="Synthetic demonstration of switchgear corrective work.",
                priority="critical",
                created_by_user_id=org.created_by_user_id,
            )
        )
        session.add(
            PreventiveSchedule(
                organization_id=org.id,
                asset_id=assets["ELC-001"],
                title="Switchgear protection relay test",
                interval_unit="monthly",
                interval_value=3,
                next_due_date=datetime.now(UTC) - timedelta(days=5),
                created_by_user_id=org.created_by_user_id,
            )
        )
        for code, days, title in [
            ("CMP-002", -3, "Synthetic B - compressor maintenance"),
            ("HVC-003", 10, "Synthetic C - ventilation service"),
        ]:
            session.add(
                PreventiveSchedule(
                    organization_id=org.id,
                    asset_id=assets[code],
                    title=title,
                    next_due_date=datetime.now(UTC) + timedelta(days=days),
                    created_by_user_id=org.created_by_user_id,
                )
            )
        category = session.get(Asset, assets["CMP-002"])
        assert category and category.category_id
        session.add(
            ComplianceRequirement(
                organization_id=org.id,
                category_id=category.category_id,
                title="Synthetic E - shared compressor permit",
                created_by_user_id=org.created_by_user_id,
            )
        )
        for source, target, kind, reason in [
            (
                "GEN-001",
                "ELC-001",
                "Power",
                "Supplies the switchgear during backup operation.",
            ),
            ("ELC-001", "HVC-001", "Power", "Feeds the chiller motor circuit."),
            ("ELC-001", "PMP-001", "Power", "Feeds the circulation pump starter."),
            (
                "PMP-001",
                "HVC-001",
                "Water",
                "Maintains flow through the chilled water loop.",
            ),
            (
                "HVC-001",
                "HVC-002",
                "Cooling",
                "Supplies chilled water to the air handler coil.",
            ),
            ("HVC-002", "CNC-001", "Cooling", "Conditions the machining enclosure."),
        ]:
            session.add(
                AssetDependency(
                    organization_id=org.id,
                    source_id=assets[source],
                    target_id=assets[target],
                    kind=kind,
                    description=reason,
                    synthetic=True,
                    evidence="Synthetic training diagram",
                )
            )
        session.commit()
    asyncio.run(serve())


async def serve() -> None:
    server = uvicorn.Server(
        uvicorn.Config(
            "app.main:app",
            host="127.0.0.1",
            port=int(os.environ.get("DEMO_PORT", "8000")),
            access_log=False,
        )
    )
    task = asyncio.create_task(server.serve())
    while not task.done():
        await asyncio.sleep(1)
        if Path("stop").exists():
            server.should_exit = True
    await task


if __name__ == "__main__":
    main()
