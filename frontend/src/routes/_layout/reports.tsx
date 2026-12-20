import { useQuery } from "@tanstack/react-query"
import { createFileRoute } from "@tanstack/react-router"
import { Download, FileSpreadsheet, FileText } from "lucide-react"
import { useState } from "react"

import { ReportingService } from "@/client"
import { PageHeader } from "@/components/Common/PageHeader"
import {
  EmptyState,
  ErrorState,
  LoadingPanelSkeleton,
} from "@/components/Common/StateFeedback"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { useOrganization } from "@/contexts/OrganizationContext"
import useCustomToast from "@/hooks/useCustomToast"

export const Route = createFileRoute("/_layout/reports")({
  component: ReportsPage,
  head: () => ({
    meta: [{ title: "Reports — AssetOrbit" }],
  }),
})

const REPORT_OPTIONS = [
  { value: "asset_inventory", label: "Asset Inventory" },
  { value: "operational_readiness", label: "Operational Readiness" },
  {
    value: "maintenance_operations",
    label: "Preventive & Corrective Maintenance",
  },
  { value: "inspection_outcomes", label: "Inspection Outcomes & Findings" },
  { value: "compliance_expiry", label: "Compliance & Certificate Expiry" },
  { value: "lifecycle_expenditure", label: "Lifecycle Expenditure" },
  { value: "asset_lifecycle_history", label: "Asset Lifecycle History" },
  { value: "organization_audit", label: "Organization Audit Activity" },
]

function ReportsPage() {
  const { activeOrg } = useOrganization()
  const activeOrgId = activeOrg?.id
  const { showErrorToast } = useCustomToast()

  const [reportType, setReportType] = useState("asset_inventory")
  const [statusFilter, setStatusFilter] = useState("")
  const [downloading, setDownloading] = useState<"csv" | "pdf" | null>(null)

  const {
    data: report,
    isLoading,
    isError,
  } = useQuery({
    queryKey: ["org-report", activeOrgId, reportType, statusFilter],
    queryFn: async () => {
      const res = await ReportingService.getOrganizationReport({
        path: { org_id: activeOrgId!, report_type: reportType },
        query: statusFilter ? { status: statusFilter } : undefined,
      })
      return res.data
    },
    enabled: Boolean(activeOrgId),
  })

  const handleDownload = async (format: "csv" | "pdf") => {
    if (!activeOrgId) return
    setDownloading(format)
    try {
      const res = await ReportingService.exportOrganizationReport({
        path: { org_id: activeOrgId, report_type: reportType },
        query: {
          format,
          ...(statusFilter ? { status: statusFilter } : {}),
        },
        responseType: "blob",
      })
      const blob = res.data as unknown as Blob
      const url = URL.createObjectURL(blob)
      const a = document.createElement("a")
      a.href = url
      a.download = `${reportType}.${format}`
      document.body.appendChild(a)
      a.click()
      a.remove()
      URL.revokeObjectURL(url)
    } catch {
      showErrorToast(`Failed to export ${format.toUpperCase()} report`)
    } finally {
      setDownloading(null)
    }
  }

  if (!activeOrgId) {
    return (
      <EmptyState
        title="No organization selected"
        description="Select an organization to generate and export reports."
      />
    )
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Reports & Exports"
        description="Organization-scoped operational, compliance, readiness, and financial reports with CSV and PDF exports."
      />

      <div className="flex flex-wrap items-end gap-4 rounded-xl border border-border/70 bg-card p-5">
        <div className="w-full space-y-3">
          <Label>Report type</Label>
          <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
            {REPORT_OPTIONS.map((opt) => (
              <button
                key={opt.value}
                type="button"
                className="ao-report-option"
                aria-pressed={reportType === opt.value}
                onClick={() => setReportType(opt.value)}
              >
                <FileText className="size-4 shrink-0 text-primary" />
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        <div className="min-w-0 flex-1 space-y-1.5 sm:min-w-[200px]">
          <Label>Status Filter (optional)</Label>
          <Input
            placeholder="e.g. active, ready, open"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
          />
        </div>

        <div className="flex gap-2">
          <Button
            variant="outline"
            onClick={() => handleDownload("csv")}
            disabled={downloading !== null}
          >
            <FileSpreadsheet className="mr-1.5 h-4 w-4" />
            Export CSV
          </Button>
          <Button
            onClick={() => handleDownload("pdf")}
            disabled={downloading !== null}
          >
            <FileText className="mr-1.5 h-4 w-4" />
            Export PDF
          </Button>
        </div>
      </div>

      {isLoading ? (
        <LoadingPanelSkeleton rows={5} />
      ) : isError || !report ? (
        <ErrorState
          title="Unable to load report"
          description="Check your permissions or try another report."
        />
      ) : (
        <div className="rounded-xl border border-border/70 bg-card p-6">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-lg font-semibold">{report.title}</h2>
              <p className="text-xs text-muted-foreground">
                {report.definition}
              </p>
            </div>
            <span className="inline-flex items-center gap-1 text-xs text-muted-foreground">
              <Download className="h-3.5 w-3.5" />
              Showing {Math.min(50, report.rows.length)} of {report.rows.length}{" "}
              rows
            </span>
          </div>

          {report.rows.length === 0 ? (
            <p className="mt-4 text-sm text-muted-foreground">
              No records matched the selected filters.
            </p>
          ) : (
            <div className="mt-4 overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-border/70 text-xs uppercase text-muted-foreground">
                  <tr>
                    {report.columns.map((col) => (
                      <th key={col} className="py-2 pr-4">
                        {col}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-border/50">
                  {report.rows.slice(0, 50).map((row, idx) => (
                    <tr key={idx}>
                      {row.map((cell, cIdx) => (
                        <td key={cIdx} className="py-2 pr-4">
                          {typeof cell === "string" &&
                          /^(status|criticality|state)$/i.test(
                            report.columns[cIdx] ?? "",
                          )
                            ? cell.replace(/_/g, " ")
                            : cell}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}
    </div>
  )
}
