"""Realistic synthetic assets for Northstar Facilities (16) and Meridian Campus (14)."""

from datetime import UTC, datetime, timedelta
from typing import TypedDict

from sqlmodel import Session, select

from app.models import (
    Asset,
    AssetCategory,
    AssetCriticality,
    AssetEvent,
    AssetEventType,
    AssetStatus,
    Department,
    Organization,
    Site,
    User,
    get_datetime_utc,
)


class _AssetSeedSpec(TypedDict):
    code: str
    name: str
    category_code: str
    category_name: str
    manufacturer: str
    model: str
    serial: str
    site_code: str
    dept_code: str
    cost: float
    criticality: AssetCriticality
    status: AssetStatus
    age_days: int
    warranty_days_left: int


NORTHSTAR_ASSETS: list[_AssetSeedSpec] = [
    {"code": "AST-CNC-001", "name": "5-Axis CNC Machining Center", "category_code": "CNC", "category_name": "CNC Machines", "manufacturer": "Haas Automation", "model": "UMC-750", "serial": "HS-750-88412", "site_code": "FAB-B", "dept_code": "MFG", "cost": 184500.0, "criticality": AssetCriticality.critical, "status": AssetStatus.active, "age_days": 540, "warranty_days_left": 555},
    {"code": "AST-CNC-002", "name": "Vertical Milling Center", "category_code": "CNC", "category_name": "CNC Machines", "manufacturer": "DMG MORI", "model": "CMX 1100 V", "serial": "DMG-1100-4419", "site_code": "FAB-B", "dept_code": "MFG", "cost": 142000.0, "criticality": AssetCriticality.high, "status": AssetStatus.active, "age_days": 420, "warranty_days_left": 310},
    {"code": "AST-CNC-003", "name": "CNC Turning Lathe", "category_code": "CNC", "category_name": "CNC Machines", "manufacturer": "Mazak", "model": "QUICK TURN 250", "serial": "MZ-250-9910", "site_code": "FAB-B", "dept_code": "MFG", "cost": 118000.0, "criticality": AssetCriticality.high, "status": AssetStatus.in_maintenance, "age_days": 780, "warranty_days_left": -45},
    {"code": "AST-GEN-001", "name": "Standby Diesel Generator 1000 kVA", "category_code": "GEN", "category_name": "Generators", "manufacturer": "Caterpillar", "model": "C32 ACERT", "serial": "CAT-C32-77201", "site_code": "PLT-A", "dept_code": "FAC", "cost": 215000.0, "criticality": AssetCriticality.critical, "status": AssetStatus.active, "age_days": 610, "warranty_days_left": 485},
    {"code": "AST-GEN-002", "name": "Auxiliary Backup Generator 350 kVA", "category_code": "GEN", "category_name": "Generators", "manufacturer": "Cummins", "model": "DQDAA-350", "serial": "CM-350-5518", "site_code": "FAB-B", "dept_code": "FAC", "cost": 89000.0, "criticality": AssetCriticality.high, "status": AssetStatus.active, "age_days": 320, "warranty_days_left": 410},
    {"code": "AST-HVC-001", "name": "Water-Cooled Centrifugal Chiller", "category_code": "HVAC", "category_name": "HVAC Systems", "manufacturer": "Trane", "model": "CVHF-400", "serial": "TR-400-1129", "site_code": "PLT-A", "dept_code": "FAC", "cost": 165000.0, "criticality": AssetCriticality.critical, "status": AssetStatus.in_maintenance, "age_days": 890, "warranty_days_left": -120},
    {"code": "AST-HVC-002", "name": "Cleanroom Air Handling Unit", "category_code": "HVAC", "category_name": "HVAC Systems", "manufacturer": "Carrier", "model": "39M Aero", "serial": "CR-39M-6620", "site_code": "FAB-B", "dept_code": "FAC", "cost": 74000.0, "criticality": AssetCriticality.high, "status": AssetStatus.active, "age_days": 290, "warranty_days_left": 440},
    {"code": "AST-HVC-003", "name": "Rooftop Packaged HVAC Unit", "category_code": "HVAC", "category_name": "HVAC Systems", "manufacturer": "York", "model": "YPAL-060", "serial": "YK-060-3381", "site_code": "PLT-A", "dept_code": "FAC", "cost": 41500.0, "criticality": AssetCriticality.medium, "status": AssetStatus.active, "age_days": 510, "warranty_days_left": 220},
    {"code": "AST-CMP-001", "name": "Rotary Screw Air Compressor 75 HP", "category_code": "COMP", "category_name": "Air Compressors", "manufacturer": "Atlas Copco", "model": "GA 55 VSD+", "serial": "AC-55-90821", "site_code": "PLT-A", "dept_code": "FAC", "cost": 46800.0, "criticality": AssetCriticality.high, "status": AssetStatus.active, "age_days": 400, "warranty_days_left": 330},
    {"code": "AST-CMP-002", "name": "Oil-Free Instrument Air Compressor", "category_code": "COMP", "category_name": "Air Compressors", "manufacturer": "Ingersoll Rand", "model": "Nirvana N37", "serial": "IR-N37-1904", "site_code": "FAB-B", "dept_code": "MFG", "cost": 52400.0, "criticality": AssetCriticality.medium, "status": AssetStatus.active, "age_days": 210, "warranty_days_left": 520},
    {"code": "AST-PMP-001", "name": "Chilled Water Circulation Pump", "category_code": "PUMP", "category_name": "Industrial Pumps", "manufacturer": "Grundfos", "model": "CR 95-3", "serial": "GF-953-4821", "site_code": "PLT-A", "dept_code": "FAC", "cost": 18200.0, "criticality": AssetCriticality.medium, "status": AssetStatus.active, "age_days": 620, "warranty_days_left": 110},
    {"code": "AST-PMP-002", "name": "High-Pressure Coolant Pump", "category_code": "PUMP", "category_name": "Industrial Pumps", "manufacturer": "Flowserve", "model": "Durco Mark 3", "serial": "FS-MK3-7741", "site_code": "FAB-B", "dept_code": "MFG", "cost": 14600.0, "criticality": AssetCriticality.medium, "status": AssetStatus.active, "age_days": 180, "warranty_days_left": 550},
    {"code": "AST-PMP-003", "name": "Legacy Boiler Feed Pump", "category_code": "PUMP", "category_name": "Industrial Pumps", "manufacturer": "KSB", "model": "Movitec V16", "serial": "KSB-16-0092", "site_code": "PLT-A", "dept_code": "FAC", "cost": 11900.0, "criticality": AssetCriticality.low, "status": AssetStatus.retired, "age_days": 1650, "warranty_days_left": -900},
    {"code": "AST-ELC-001", "name": "Main Medium-Voltage Switchgear", "category_code": "ELEC", "category_name": "Electrical Equipment", "manufacturer": "Schneider Electric", "model": "SM6-24", "serial": "SE-SM6-8120", "site_code": "PLT-A", "dept_code": "FAC", "cost": 128000.0, "criticality": AssetCriticality.critical, "status": AssetStatus.active, "age_days": 730, "warranty_days_left": 365},
    {"code": "AST-ELC-002", "name": "Dry-Type Step-Down Transformer 1500 kVA", "category_code": "ELEC", "category_name": "Electrical Equipment", "manufacturer": "ABB", "model": "Resibloc 1500", "serial": "ABB-1500-332", "site_code": "FAB-B", "dept_code": "FAC", "cost": 68500.0, "criticality": AssetCriticality.high, "status": AssetStatus.active, "age_days": 490, "warranty_days_left": 240},
    {"code": "AST-ELC-003", "name": "Harmonic Filter Bank", "category_code": "ELEC", "category_name": "Electrical Equipment", "manufacturer": "Eaton", "model": "PowerXL AF", "serial": "ET-AF-4401", "site_code": "FAB-B", "dept_code": "MFG", "cost": 22400.0, "criticality": AssetCriticality.low, "status": AssetStatus.draft, "age_days": 14, "warranty_days_left": 715},
]

MERIDIAN_ASSETS: list[_AssetSeedSpec] = [
    {"code": "EDU-LAB-001", "name": "Scanning Electron Microscope", "category_code": "LAB", "category_name": "Laboratory Instruments", "manufacturer": "JEOL", "model": "JSM-IT500", "serial": "JL-500-29104", "site_code": "NSW-1", "dept_code": "MET", "cost": 195000.0, "criticality": AssetCriticality.critical, "status": AssetStatus.active, "age_days": 480, "warranty_days_left": 250},
    {"code": "EDU-LAB-002", "name": "HPLC Analytical System", "category_code": "LAB", "category_name": "Laboratory Instruments", "manufacturer": "Agilent", "model": "1260 Infinity II", "serial": "AG-1260-8832", "site_code": "NSW-1", "dept_code": "MET", "cost": 64000.0, "criticality": AssetCriticality.high, "status": AssetStatus.active, "age_days": 310, "warranty_days_left": 420},
    {"code": "EDU-LAB-003", "name": "UV-Vis Spectrophotometer", "category_code": "LAB", "category_name": "Laboratory Instruments", "manufacturer": "Shimadzu", "model": "UV-2600i", "serial": "SH-2600-5190", "site_code": "NSW-1", "dept_code": "MET", "cost": 18500.0, "criticality": AssetCriticality.medium, "status": AssetStatus.in_maintenance, "age_days": 670, "warranty_days_left": -20},
    {"code": "EDU-CMP-001", "name": "CAD & Simulation Workstation #1", "category_code": "COMP", "category_name": "Computers", "manufacturer": "Dell", "model": "Precision 7960", "serial": "DL-7960-1102", "site_code": "NSW-1", "dept_code": "MET", "cost": 6200.0, "criticality": AssetCriticality.medium, "status": AssetStatus.active, "age_days": 200, "warranty_days_left": 895},
    {"code": "EDU-CMP-002", "name": "CAD & Simulation Workstation #2", "category_code": "COMP", "category_name": "Computers", "manufacturer": "Dell", "model": "Precision 7960", "serial": "DL-7960-1103", "site_code": "NSW-1", "dept_code": "MET", "cost": 6200.0, "criticality": AssetCriticality.medium, "status": AssetStatus.active, "age_days": 200, "warranty_days_left": 895},
    {"code": "EDU-CMP-003", "name": "Lab Data Acquisition Server", "category_code": "COMP", "category_name": "Computers", "manufacturer": "HPE", "model": "ProLiant DL380 Gen11", "serial": "HPE-380-9012", "site_code": "NSW-1", "dept_code": "MET", "cost": 14800.0, "criticality": AssetCriticality.high, "status": AssetStatus.active, "age_days": 340, "warranty_days_left": 755},
    {"code": "EDU-PRJ-001", "name": "Auditorium Laser Projector", "category_code": "PROJ", "category_name": "Projectors", "manufacturer": "Epson", "model": "EB-PU2010B", "serial": "EP-2010-4418", "site_code": "NSW-1", "dept_code": "MET", "cost": 9400.0, "criticality": AssetCriticality.medium, "status": AssetStatus.active, "age_days": 410, "warranty_days_left": 320},
    {"code": "EDU-PRJ-002", "name": "Seminar Room Short-Throw Projector", "category_code": "PROJ", "category_name": "Projectors", "manufacturer": "Sony", "model": "VPL-PHZ61", "serial": "SN-61-7719", "site_code": "NSW-1", "dept_code": "MET", "cost": 4100.0, "criticality": AssetCriticality.low, "status": AssetStatus.retired, "age_days": 1420, "warranty_days_left": -690},
    {"code": "EDU-NET-001", "name": "Core Campus Distribution Switch", "category_code": "NET", "category_name": "Network Equipment", "manufacturer": "Cisco", "model": "Catalyst 9300-48P", "serial": "CS-9300-3321", "site_code": "NSW-1", "dept_code": "MET", "cost": 11200.0, "criticality": AssetCriticality.critical, "status": AssetStatus.active, "age_days": 520, "warranty_days_left": 575},
    {"code": "EDU-NET-002", "name": "Next-Gen Perimeter Firewall", "category_code": "NET", "category_name": "Network Equipment", "manufacturer": "Fortinet", "model": "FortiGate 200F", "serial": "FG-200F-8812", "site_code": "NSW-1", "dept_code": "MET", "cost": 8900.0, "criticality": AssetCriticality.critical, "status": AssetStatus.active, "age_days": 380, "warranty_days_left": 350},
    {"code": "EDU-UPS-001", "name": "Lab Rack Online UPS 20 kVA", "category_code": "UPS", "category_name": "UPS Systems", "manufacturer": "APC", "model": "Smart-UPS SRT 20kVA", "serial": "APC-20K-6640", "site_code": "NSW-1", "dept_code": "MET", "cost": 16500.0, "criticality": AssetCriticality.high, "status": AssetStatus.active, "age_days": 450, "warranty_days_left": 280},
    {"code": "EDU-UPS-002", "name": "Microscopy Isolation UPS 10 kVA", "category_code": "UPS", "category_name": "UPS Systems", "manufacturer": "Eaton", "model": "9PX 10000i", "serial": "ET-9PX-2219", "site_code": "NSW-1", "dept_code": "MET", "cost": 9200.0, "criticality": AssetCriticality.high, "status": AssetStatus.active, "age_days": 260, "warranty_days_left": 470},
    {"code": "EDU-CAL-001", "name": "6.5-Digit Precision Multimeter", "category_code": "CAL", "category_name": "Calibration Devices", "manufacturer": "Keysight", "model": "34465A", "serial": "KS-34465-9102", "site_code": "NSW-1", "dept_code": "MET", "cost": 2950.0, "criticality": AssetCriticality.high, "status": AssetStatus.active, "age_days": 290, "warranty_days_left": 440},
    {"code": "EDU-CAL-002", "name": "Dry-Well Temperature Calibrator", "category_code": "CAL", "category_name": "Calibration Devices", "manufacturer": "Fluke", "model": "9142-P", "serial": "FL-9142-1180", "site_code": "NSW-1", "dept_code": "MET", "cost": 7400.0, "criticality": AssetCriticality.medium, "status": AssetStatus.active, "age_days": 175, "warranty_days_left": 555},
]


def ordered_demo_assets(session: Session, org: Organization) -> list[Asset]:
    """Keep positional lifecycle and compliance fixtures tied to their declared assets."""
    specs = NORTHSTAR_ASSETS if org.slug == "northstar-facilities" else MERIDIAN_ASSETS
    assets = session.exec(select(Asset).where(Asset.organization_id == org.id)).all()
    by_code = {a.asset_code: a for a in assets}
    return [by_code[spec["code"]] for spec in specs]


def seed_org_assets(
    session: Session,
    org: Organization,
    owner: User,
    specs: list[_AssetSeedSpec],
) -> int:
    """Idempotently seed categories, assets, and registration events for an org."""
    now = get_datetime_utc()
    today = datetime.now(UTC)

    sites = {
        s.code: s
        for s in session.exec(
            select(Site).where(Site.organization_id == org.id)
        ).all()
    }
    depts = {
        d.code: d
        for d in session.exec(
            select(Department).where(Department.organization_id == org.id)
        ).all()
    }
    cats: dict[str, AssetCategory] = {
        c.code: c
        for c in session.exec(
            select(AssetCategory).where(AssetCategory.organization_id == org.id)
        ).all()
    }

    created_count = 0
    for item in specs:
        cat = cats.get(item["category_code"])
        if not cat:
            cat = AssetCategory(
                organization_id=org.id,
                name=item["category_name"],
                code=item["category_code"],
                created_at=now,
                updated_at=now,
            )
            session.add(cat)
            session.flush()
            cats[cat.code] = cat

        existing = session.exec(
            select(Asset).where(
                Asset.organization_id == org.id,
                Asset.asset_code == item["code"],
            )
        ).first()
        if existing:
            continue

        site = sites.get(item["site_code"])
        dept = depts.get(item["dept_code"])
        acq = today - timedelta(days=item["age_days"])
        inst = acq + timedelta(days=14)
        warranty = today + timedelta(days=item["warranty_days_left"])

        asset = Asset(
            organization_id=org.id,
            asset_code=item["code"],
            name=item["name"],
            category_id=cat.id,
            manufacturer=item["manufacturer"],
            model=item["model"],
            serial_number=item["serial"],
            site_id=site.id if site else None,
            department_id=dept.id if dept else None,
            custodian_user_id=owner.id,
            acquisition_date=acq,
            installation_date=inst,
            purchase_cost=item["cost"],
            currency="USD",
            warranty_expiry=warranty,
            criticality=item["criticality"].value,
            status=item["status"].value,
            created_by_user_id=owner.id,
            created_at=now,
            updated_at=now,
        )
        session.add(asset)
        session.flush()

        session.add(
            AssetEvent(
                organization_id=org.id,
                asset_id=asset.id,
                actor_user_id=owner.id,
                event_type=AssetEventType.registered.value,
                summary=f"Asset {asset.asset_code} ({asset.name}) registered",
                created_at=acq,
            )
        )
        created_count += 1

    return created_count
