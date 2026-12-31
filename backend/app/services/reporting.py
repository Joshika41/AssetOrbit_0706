"""Centralized Reporting Service & PDF/CSV Export (Phase 7)."""

import csv
import io
import uuid
from datetime import UTC, datetime
from typing import Any

from fpdf import FPDF
from pydantic import BaseModel
from sqlmodel import Session, col, select

from app.models import (
    Asset,
    AssetEvent,
    ComplianceRequirement,
    Inspection,
    MaintenanceRecord,
    Organization,
    PreventiveSchedule,
    WorkOrder,
)
from app.services.costs import compute_asset_cost_breakdown
from app.services.readiness import (
    READINESS_POLICY_VERSION,
    evaluate_organization_readiness,
)

REPORT_TYPES: dict[str, dict[str, str]] = {
    "asset_inventory": {
        "title": "Asset Inventory Report",
        "definition": "Organization-scoped asset register with criticality, lifecycle status, and acquisition metadata.",
    },
    "operational_readiness": {
        "title": "Operational Readiness Report",
        "definition": f"Deterministic readiness verdicts ({READINESS_POLICY_VERSION}) with blocker and warning counts.",
    },
    "maintenance_operations": {
        "title": "Preventive & Corrective Maintenance Report",
        "definition": "Preventive schedules, completion records, and corrective work orders.",
    },
    "inspection_outcomes": {
        "title": "Inspection Outcomes & Findings Report",
        "definition": "Asset inspection outcomes, findings, and linked corrective work order status.",
    },
    "compliance_expiry": {
        "title": "Compliance & Certificate Expiry Report",
        "definition": "Mandatory and optional compliance requirements with deterministic status evaluation.",
    },
    "lifecycle_expenditure": {
        "title": "Lifecycle Expenditure Report",
        "definition": "Currency-separated acquisition, preventive, corrective, and other recorded expenses.",
    },
    "asset_lifecycle_history": {
        "title": "Asset Lifecycle History Report",
        "definition": "Chronological AssetEvent records across registration, maintenance, compliance, and costs.",
    },
    "organization_audit": {
        "title": "Organization Audit Activity Report",
        "definition": "Immutable-by-workflow organization audit trail of domain mutations.",
    },
}


class ReportPayload(BaseModel):
    report_type: str
    title: str
    definition: str
    organization_name: str
    generated_at: datetime
    applied_filters: dict[str, str]
    columns: list[str]
    rows: list[list[str]]
    summary: dict[str, Any]


def _sanitize_csv_cell(value: str) -> str:
    """Prevent spreadsheet formula injection."""
    if value and value[0] in ("=", "+", "-", "@", "\t", "\r"):
        return f"'{value}"
    return value


def generate_report(
    session: Session,
    org: Organization,
    report_type: str,
    *,
    department_id: uuid.UUID | None = None,
    site_id: uuid.UUID | None = None,
    asset_id: uuid.UUID | None = None,
    status: str | None = None,
    date_from: datetime | None = None,
    date_to: datetime | None = None,
) -> ReportPayload:
    if report_type not in REPORT_TYPES:
        raise ValueError(f"Unsupported report_type: {report_type}")

    generated_at = datetime.now(UTC)
    meta = REPORT_TYPES[report_type]
    applied_filters: dict[str, str] = {}
    if department_id:
        applied_filters["department_id"] = str(department_id)
    if site_id:
        applied_filters["site_id"] = str(site_id)
    if asset_id:
        applied_filters["asset_id"] = str(asset_id)
    if status:
        applied_filters["status"] = status
    if date_from:
        applied_filters["date_from"] = date_from.isoformat()
    if date_to:
        applied_filters["date_to"] = date_to.isoformat()

    asset_stmt = select(Asset).where(Asset.organization_id == org.id)
    if department_id:
        asset_stmt = asset_stmt.where(Asset.department_id == department_id)
    if site_id:
        asset_stmt = asset_stmt.where(Asset.site_id == site_id)
    if asset_id:
        asset_stmt = asset_stmt.where(Asset.id == asset_id)
    if status and report_type == "asset_inventory":
        asset_stmt = asset_stmt.where(Asset.status == status)
    assets = list(session.exec(asset_stmt.order_by(Asset.asset_code)).all())
    asset_map = {a.id: a for a in assets}
    asset_ids = set(asset_map.keys())

    columns: list[str] = []
    rows: list[list[str]] = []
    summary: dict[str, Any] = {"row_count": 0}

    if report_type == "asset_inventory":
        columns = ["Asset Code", "Name", "Status", "Criticality", "Currency", "Purchase Cost"]
        for a in assets:
            rows.append([
                a.asset_code,
                a.name,
                a.status,
                a.criticality,
                a.currency or "USD",
                f"{a.purchase_cost:.2f}" if a.purchase_cost is not None else "Unrecorded",
            ])
        summary = {"total_assets": len(assets)}

    elif report_type == "operational_readiness":
        columns = ["Asset Code", "Name", "Lifecycle", "Readiness State", "Blockers", "Warnings", "Policy"]
        state_counts: dict[str, int] = {}
        for r in evaluate_organization_readiness(session, org.id, assets, now=generated_at):
            if status and r.state.value != status:
                continue
            state_counts[r.state.value] = state_counts.get(r.state.value, 0) + 1
            rows.append([
                r.asset_code,
                r.asset_name,
                r.lifecycle_status.value,
                r.state.value,
                str(len(r.blockers)),
                str(len(r.warnings)),
                r.policy_version,
            ])
        summary = {"state_counts": state_counts}

    elif report_type == "maintenance_operations":
        columns = ["Type", "Asset Code", "Title / Summary", "Status", "Due / Date"]
        wos = session.exec(
            select(WorkOrder).where(WorkOrder.organization_id == org.id)
        ).all()
        for wo in wos:
            if wo.asset_id not in asset_ids:
                continue
            if status and wo.status != status:
                continue
            a = asset_map[wo.asset_id]
            rows.append([
                f"Work Order ({wo.priority})",
                a.asset_code,
                f"{wo.wo_number}: {wo.title}",
                wo.status,
                wo.due_date.strftime("%Y-%m-%d") if wo.due_date else "—",
            ])
        scheds = session.exec(
            select(PreventiveSchedule).where(PreventiveSchedule.organization_id == org.id)
        ).all()
        for sc in scheds:
            if sc.asset_id not in asset_ids:
                continue
            a = asset_map[sc.asset_id]
            rows.append([
                "Preventive Schedule",
                a.asset_code,
                sc.title,
                "active" if sc.is_active else "inactive",
                sc.next_due_date.strftime("%Y-%m-%d"),
            ])
        mrs = session.exec(
            select(MaintenanceRecord).where(MaintenanceRecord.organization_id == org.id)
        ).all()
        summary = {"work_orders": len(wos), "schedules": len(scheds), "records": len(mrs)}

    elif report_type == "inspection_outcomes":
        columns = ["Asset Code", "Title", "Outcome", "Linked WO", "Completed At"]
        insps = session.exec(
            select(Inspection).where(Inspection.organization_id == org.id)
        ).all()
        for insp in insps:
            if insp.asset_id not in asset_ids:
                continue
            if status and insp.outcome != status:
                continue
            a = asset_map[insp.asset_id]
            rows.append([
                a.asset_code,
                insp.title,
                str(insp.outcome or ""),
                str(insp.linked_work_order_id) if insp.linked_work_order_id else "None",
                insp.completed_at.strftime("%Y-%m-%d") if insp.completed_at else "—",
            ])
        summary = {"total_inspections": len(rows)}

    elif report_type == "compliance_expiry":
        columns = ["Asset Code", "Requirement", "Type", "Mandatory", "Applicable"]
        reqs = session.exec(
            select(ComplianceRequirement).where(
                ComplianceRequirement.organization_id == org.id
            )
        ).all()
        for req in reqs:
            if req.asset_id and req.asset_id not in asset_ids:
                continue
            code = (
                asset_map[req.asset_id].asset_code
                if (req.asset_id is not None and req.asset_id in asset_map)
                else "Org-wide"
            )
            rows.append([
                code,
                req.title,
                str(req.requirement_type or "other"),
                "Yes" if req.is_mandatory else "No",
                "Yes" if req.is_applicable else "No",
            ])
        summary = {"total_requirements": len(rows)}

    elif report_type == "lifecycle_expenditure":
        columns = [
            "Asset Code",
            "Name",
            "Currency",
            "Acquisition",
            "Preventive",
            "Corrective",
            "Other",
            "Total Recorded",
            "Other Recorded Currencies",
        ]
        for a in assets:
            b = compute_asset_cost_breakdown(session, org.id, a)
            rows.append([
                b.asset_code,
                b.asset_name,
                b.currency,
                str(b.acquisition_cost) if b.acquisition_cost is not None else "Unrecorded",
                str(b.preventive_maintenance_cost),
                str(b.corrective_repair_cost),
                str(b.other_expense_cost),
                str(b.total_recorded_ownership_cost)
                if b.total_recorded_ownership_cost is not None
                else "—",
                ", ".join(b.other_currencies),
            ])
        summary = {"assets_evaluated": len(rows)}

    elif report_type in ("asset_lifecycle_history", "organization_audit"):
        columns = ["Timestamp (UTC)", "Asset Code", "Event Type", "Summary"]
        ev_stmt = select(AssetEvent).where(AssetEvent.organization_id == org.id)
        if asset_id:
            ev_stmt = ev_stmt.where(AssetEvent.asset_id == asset_id)
        if date_from:
            ev_stmt = ev_stmt.where(AssetEvent.created_at >= date_from)
        if date_to:
            ev_stmt = ev_stmt.where(AssetEvent.created_at <= date_to)
        events = session.exec(
            ev_stmt.order_by(col(AssetEvent.created_at).desc()).limit(500)
        ).all()
        for ev in events:
            if department_id or site_id:
                if ev.asset_id not in asset_ids:
                    continue
            code = asset_map[ev.asset_id].asset_code if ev.asset_id in asset_map else str(ev.asset_id)[:8]
            rows.append([
                ev.created_at.strftime("%Y-%m-%d %H:%M:%S"),
                code,
                ev.event_type,
                ev.summary,
            ])
        summary = {"events_returned": len(rows)}

    summary["row_count"] = len(rows)
    return ReportPayload(
        report_type=report_type,
        title=meta["title"],
        definition=meta["definition"],
        organization_name=org.name,
        generated_at=generated_at,
        applied_filters=applied_filters,
        columns=columns,
        rows=rows,
        summary=summary,
    )


def export_report_csv(report: ReportPayload) -> bytes:
    buf = io.StringIO()
    writer = csv.writer(buf)
    writer.writerow([_sanitize_csv_cell(c) for c in report.columns])
    for row in report.rows:
        writer.writerow([_sanitize_csv_cell(cell) for cell in row])
    return buf.getvalue().encode("utf-8-sig")


def _pdf_text(value: str) -> str:
    """Normalize text for the bundled Helvetica core font."""
    return value.encode("cp1252", "replace").decode("cp1252")


class _ReportPDF(FPDF):
    def __init__(self, report: ReportPayload) -> None:
        super().__init__(orientation="L", unit="mm", format="A4")
        self.report = report
        self.set_auto_page_break(auto=True, margin=15)

    def header(self) -> None:
        self.set_font("Helvetica", "B", 12)
        self.cell(
            0, 7, f"AssetOrbit - {self.report.title}", new_x="LMARGIN", new_y="NEXT"
        )
        self.set_font("Helvetica", "", 8)
        self.cell(
            0,
            5,
            _pdf_text(
                f"Organization: {self.report.organization_name} | Generated: {self.report.generated_at.strftime('%Y-%m-%d %H:%M UTC')}"
            ),
            new_x="LMARGIN",
            new_y="NEXT",
        )
        self.ln(2)

    def footer(self) -> None:
        self.set_y(-12)
        self.set_font("Helvetica", "I", 8)
        self.cell(0, 8, f"Page {self.page_no()}/{{nb}}", align="C")


def export_report_pdf(report: ReportPayload) -> bytes:
    pdf = _ReportPDF(report)
    pdf.core_fonts_encoding = "cp1252"
    pdf.alias_nb_pages()
    pdf.add_page()

    pdf.set_font("Helvetica", "", 9)
    pdf.multi_cell(0, 5, _pdf_text(f"Definition: {report.definition}"))
    if report.applied_filters:
        filters_str = ", ".join(f"{k}={v}" for k, v in report.applied_filters.items())
        pdf.multi_cell(0, 5, _pdf_text(f"Applied Filters: {filters_str}"))
    pdf.ln(3)

    col_count = max(len(report.columns), 1)
    usable_width = pdf.w - pdf.l_margin - pdf.r_margin
    col_w = usable_width / col_count

    pdf.set_font("Helvetica", "B", 8)
    for col_name in report.columns:
        pdf.cell(col_w, 7, _pdf_text(col_name[:28]), border=1)
    pdf.ln()

    pdf.set_font("Helvetica", "", 8)
    if not report.rows:
        pdf.cell(usable_width, 7, "No records matched the selected filters.", border=1)
        pdf.ln()
    else:
        for row in report.rows:
            for cell in row:
                pdf.cell(col_w, 6, _pdf_text(cell[:32]), border=1)
            pdf.ln()

    return bytes(pdf.output())
