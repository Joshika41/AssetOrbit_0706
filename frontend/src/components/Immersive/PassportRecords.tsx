import { useQuery } from "@tanstack/react-query"
import { Link } from "@tanstack/react-router"
import {
  CalendarDays,
  ClipboardCheck,
  Download,
  FileText,
  Wrench,
} from "lucide-react"
import { type ReactNode, useState } from "react"
import {
  type AssetDocumentPublic,
  ComplianceService,
  LifecycleService,
} from "@/client"
import {
  EmptyState,
  ErrorState,
  LoadingPanelSkeleton,
} from "@/components/Common/StateFeedback"
import {
  type SemanticStatus,
  StatusBadge,
} from "@/components/Common/StatusBadge"
import { Button } from "@/components/ui/button"
import useCustomToast from "@/hooks/useCustomToast"

type Props = { orgId: string; assetId: string }
const label = (s: string) => s.replace(/_/g, " ")
const tone = (s: string): SemanticStatus =>
  ["valid", "verified", "completed", "pass", "resolved"].includes(s)
    ? "ready"
    : ["missing", "expired", "rejected", "fail", "open"].includes(s)
      ? "critical"
      : ["expiring_soon", "on_hold", "overdue"].includes(s)
        ? "attention"
        : "info"
const date = (s?: string | null) =>
  s
    ? new Date(s).toLocaleDateString(undefined, {
        year: "numeric",
        month: "short",
        day: "numeric",
      })
    : "—"
type Row = {
  id: string
  title: string
  detail: string
  status: string
  action?: ReactNode
}
function Section({
  title,
  rows,
  loading,
  error,
  retry,
  icon,
}: {
  title: string
  rows: Row[]
  loading: boolean
  error: boolean
  retry: () => void
  icon: ReactNode
}) {
  return (
    <section className="rounded-xl border border-border bg-card overflow-hidden">
      <div className="flex items-center justify-between gap-2 border-b border-border p-4">
        <h3 className="flex items-center gap-2 font-semibold">
          {icon}
          {title}
        </h3>
        {!loading && !error && (
          <span className="font-mono text-xs text-muted-foreground">
            {rows.length} records
          </span>
        )}
      </div>
      {loading ? (
        <LoadingPanelSkeleton />
      ) : error ? (
        <ErrorState title="Unable to load records" onRetry={retry} />
      ) : rows.length === 0 ? (
        <div className="p-4">
          <EmptyState
            title="No records found"
            description="No matching records are available for this asset."
          />
        </div>
      ) : (
        <div className="divide-y divide-border">
          {rows.map((row) => (
            <div
              className="flex flex-wrap items-center justify-between gap-3 p-4"
              key={row.id}
            >
              <div className="min-w-0 flex-1">
                <p className="font-medium">{row.title}</p>
                <p className="mt-1 text-xs text-muted-foreground">
                  {row.detail}
                </p>
              </div>
              <StatusBadge
                status={tone(row.status)}
                label={label(row.status)}
              />
              {row.action}
            </div>
          ))}
        </div>
      )}
    </section>
  )
}
export function PassportMaintenance({ orgId, assetId }: Props) {
  const options = { path: { org_id: orgId }, query: { asset_id: assetId } }
  const orders = useQuery({
    queryKey: ["org", orgId, "work-orders", assetId],
    queryFn: async () => (await LifecycleService.listWorkOrders(options)).data,
  })
  const schedules = useQuery({
    queryKey: ["org", orgId, "preventive-schedules", assetId],
    queryFn: async () =>
      (await LifecycleService.listPreventiveSchedules(options)).data,
  })
  const inspections = useQuery({
    queryKey: ["org", orgId, "inspections", assetId],
    queryFn: async () => (await LifecycleService.listInspections(options)).data,
  })
  const records = useQuery({
    queryKey: ["org", orgId, "maintenance-records", assetId],
    queryFn: async () =>
      (await LifecycleService.listMaintenanceRecords(options)).data,
  })
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm text-muted-foreground">
          Recorded maintenance and inspection activity for this asset.
        </p>
        <Button asChild variant="outline" size="sm">
          <Link to="/maintenance">Manage maintenance</Link>
        </Button>
      </div>
      <div className="grid gap-4 xl:grid-cols-2">
        <Section
          title="Work orders"
          icon={<Wrench className="size-4 text-primary" />}
          rows={(orders.data?.data ?? [])
            .filter((r) => r.asset_id === assetId)
            .map((r) => ({
              id: r.id,
              title: r.title,
              detail: r.wo_number + " · " + label(r.priority) + " priority",
              status: r.status,
            }))}
          loading={orders.isLoading}
          error={orders.isError}
          retry={() => void orders.refetch()}
        />
        <Section
          title="Preventive schedules"
          icon={<CalendarDays className="size-4 text-primary" />}
          rows={(schedules.data?.data ?? [])
            .filter((r) => r.asset_id === assetId)
            .map((r) => ({
              id: r.id,
              title: r.title,
              detail: "Next due " + date(r.next_due_date),
              status: r.is_active ? "scheduled" : "inactive",
            }))}
          loading={schedules.isLoading}
          error={schedules.isError}
          retry={() => void schedules.refetch()}
        />
        <Section
          title="Inspections"
          icon={<ClipboardCheck className="size-4 text-primary" />}
          rows={(inspections.data?.data ?? [])
            .filter((r) => r.asset_id === assetId)
            .map((r) => ({
              id: r.id,
              title: r.title,
              detail: r.completed_at
                ? "Completed " + date(r.completed_at)
                : "Awaiting completion",
              status: r.outcome ?? r.status,
            }))}
          loading={inspections.isLoading}
          error={inspections.isError}
          retry={() => void inspections.refetch()}
        />
        <Section
          title="Maintenance records"
          icon={<FileText className="size-4 text-primary" />}
          rows={(records.data?.data ?? [])
            .filter((r) => r.asset_id === assetId)
            .map((r) => ({
              id: r.id,
              title: r.title,
              detail:
                "Due " +
                date(r.due_date) +
                (r.completed_at ? " · Completed " + date(r.completed_at) : ""),
              status: r.status,
            }))}
          loading={records.isLoading}
          error={records.isError}
          retry={() => void records.refetch()}
        />
      </div>
    </div>
  )
}
export function PassportCompliance({ orgId, assetId }: Props) {
  const [downloading, setDownloading] = useState<string>()
  const { showErrorToast } = useCustomToast()
  const docs = useQuery({
    queryKey: ["org", orgId, "documents", assetId],
    queryFn: async () =>
      (
        await ComplianceService.listAssetDocuments({
          path: { org_id: orgId, asset_id: assetId },
        })
      ).data,
  })
  const overview = useQuery({
    queryKey: ["org", orgId, "compliance", "overview"],
    queryFn: async () =>
      (
        await ComplianceService.getComplianceOverview({
          path: { org_id: orgId },
        })
      ).data,
  })
  async function download(doc: AssetDocumentPublic) {
    setDownloading(doc.id)
    try {
      const res = await ComplianceService.downloadDocument({
        path: { org_id: orgId, doc_id: doc.id },
        responseType: "blob",
      })
      if (!(res.data instanceof Blob)) throw Error("Invalid document response")
      const ext =
        (
          {
            "application/pdf": ".pdf",
            "image/jpeg": ".jpg",
            "image/png": ".png",
            "image/webp": ".webp",
          } as Record<string, string>
        )[res.data.type] ?? ""
      const url = URL.createObjectURL(res.data),
        a = document.createElement("a")
      a.href = url
      a.download = doc.title.replace(/[^a-z0-9._ -]/gi, "_") + ext
      a.click()
      window.setTimeout(() => URL.revokeObjectURL(url), 1000)
    } catch {
      showErrorToast(
        "Document download failed. Try again or check your permissions.",
      )
    } finally {
      setDownloading(undefined)
    }
  }
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm text-muted-foreground">
          Compliance requirements and authenticated evidence for this asset.
        </p>
        <Button asChild variant="outline" size="sm">
          <Link to="/compliance">Compliance workspace</Link>
        </Button>
      </div>
      <Section
        title="Requirement evaluation"
        icon={<ClipboardCheck className="size-4 text-primary" />}
        rows={(overview.data?.items ?? [])
          .filter((r) => r.asset_id === assetId)
          .map((r) => ({
            id: r.requirement_id,
            title: r.requirement_title,
            detail:
              (r.is_mandatory ? "Mandatory" : "Optional") +
              " · Expiry " +
              date(r.expiry_date),
            status: r.state,
          }))}
        loading={overview.isLoading}
        error={overview.isError}
        retry={() => void overview.refetch()}
      />
      <Section
        title="Secure document vault"
        icon={<FileText className="size-4 text-primary" />}
        rows={(docs.data?.data ?? [])
          .filter((r) => r.asset_id === assetId)
          .map((r) => ({
            id: r.id,
            title: r.title,
            detail:
              "Version " +
              r.current_version +
              " · Expiry " +
              date(r.expiry_date),
            status: r.computed_state,
            action: (
              <Button
                size="sm"
                variant="outline"
                disabled={Boolean(downloading)}
                onClick={() => void download(r)}
              >
                <Download className="size-4" />
                {downloading === r.id ? "Downloading…" : "Download"}
              </Button>
            ),
          }))}
        loading={docs.isLoading}
        error={docs.isError}
        retry={() => void docs.refetch()}
      />
    </div>
  )
}
