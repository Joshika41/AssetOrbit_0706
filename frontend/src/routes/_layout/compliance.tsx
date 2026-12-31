import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { createFileRoute, Link as RouterLink } from "@tanstack/react-router"
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  Clock,
  ExternalLink,
  FileWarning,
  Plus,
  Search,
  ShieldCheck,
  X,
  XCircle,
} from "lucide-react"
import { motion, useReducedMotion } from "motion/react"
import { useMemo, useState } from "react"

import {
  AssetsService,
  ComplianceService,
  type ComplianceState,
  type OrganizationRole,
  type RequirementType,
} from "@/client"
import { PageHeader } from "@/components/Common/PageHeader"
import {
  EmptyState,
  ErrorState,
  LoadingPanelSkeleton,
} from "@/components/Common/StateFeedback"
import {
  type SemanticStatus,
  StatusBadge,
} from "@/components/Common/StatusBadge"
import { Distribution, Panel } from "@/components/Orbital/Intelligence"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { LoadingButton } from "@/components/ui/loading-button"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { useOrganization } from "@/contexts/OrganizationContext"
import useCustomToast from "@/hooks/useCustomToast"
import { useEvidenceTarget } from "@/hooks/useEvidenceTarget"
import { cn } from "@/lib/utils"
import { handleError } from "@/utils"

export const Route = createFileRoute("/_layout/compliance")({
  component: CompliancePage,
  head: () => ({
    meta: [
      {
        title: "Compliance & Document Vault — AssetOrbit",
      },
    ],
  }),
})

const COMPLIANCE_BADGE: Record<
  ComplianceState,
  { status: SemanticStatus; label: string }
> = {
  valid: { status: "ready", label: "Valid" },
  expiring_soon: { status: "attention", label: "Expiring soon" },
  expired: { status: "critical", label: "Expired" },
  missing: { status: "critical", label: "Missing" },
  pending_verification: { status: "info", label: "Pending review" },
  rejected: { status: "critical", label: "Rejected" },
  not_applicable: { status: "neutral", label: "Not applicable" },
}

const KPI_STATES: ReadonlyArray<{
  state: ComplianceState
  label: string
  Icon: typeof CheckCircle2
  iconWrap: string
}> = [
  {
    state: "valid",
    label: "Valid",
    Icon: CheckCircle2,
    iconWrap: "border-ready-border bg-ready-bg text-ready",
  },
  {
    state: "expiring_soon",
    label: "Expiring soon",
    Icon: Clock,
    iconWrap: "border-attention-border bg-attention-bg text-attention",
  },
  {
    state: "expired",
    label: "Expired",
    Icon: XCircle,
    iconWrap: "border-critical-border bg-critical-bg text-critical",
  },
  {
    state: "missing",
    label: "Missing evidence",
    Icon: FileWarning,
    iconWrap: "border-critical-border bg-critical-bg text-critical",
  },
]

function fmtDate(iso?: string | null) {
  if (!iso) return null
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return null
  return d.toLocaleDateString(undefined, {
    year: "numeric",
    month: "short",
    day: "numeric",
  })
}

function CompliancePage() {
  const { activeOrg, canManageStructure } = useOrganization()
  if (!activeOrg) {
    return (
      <EmptyState
        title="No active organization"
        description="Select an organization to view compliance requirements and evidence."
      />
    )
  }
  return (
    <ComplianceWorkspace
      key={activeOrg.id}
      activeOrg={activeOrg}
      canManageStructure={canManageStructure}
    />
  )
}

function ComplianceWorkspace({
  activeOrg,
  canManageStructure,
}: {
  activeOrg: { id: string; name: string; role: OrganizationRole }
  canManageStructure: boolean
}) {
  const queryClient = useQueryClient()
  const { showSuccessToast, showErrorToast } = useCustomToast()
  const reduced = useReducedMotion()
  const orgId = activeOrg.id
  const evidence = useEvidenceTarget()
  const canUpload = canManageStructure || activeOrg.role === "technician"
  const [uploadTarget, setUploadTarget] = useState<{
    assetId: string
    requirementId: string
    title: string
  } | null>(null)

  const [search, setSearch] = useState("")
  const [stateFilter, setStateFilter] = useState("all")
  const [showAddForm, setShowAddForm] = useState(false)

  const [reqTitle, setReqTitle] = useState("")
  const [reqType, setReqType] = useState<RequirementType>("safety_inspection")
  const [reqAssetId, setReqAssetId] = useState("all")

  const overviewQuery = useQuery({
    queryKey: ["org", orgId, "compliance", "overview"],
    queryFn: async () =>
      (
        await ComplianceService.getComplianceOverview({
          path: { org_id: orgId },
        })
      ).data,
    enabled: Boolean(orgId),
  })

  const assetsQuery = useQuery({
    queryKey: ["org", orgId, "assets", "compliance-select"],
    queryFn: async () =>
      (
        await AssetsService.listAssets({
          path: { org_id: orgId },
          query: { limit: 100 },
        })
      ).data,
    enabled: Boolean(orgId),
  })

  const createReqMutation = useMutation({
    mutationFn: async () =>
      ComplianceService.createComplianceRequirement({
        path: { org_id: orgId },
        body: {
          title: reqTitle.trim(),
          requirement_type: reqType,
          asset_id: reqAssetId === "all" ? null : reqAssetId,
          is_mandatory: true,
          warning_days: 30,
        },
      }),
    onSuccess: () => {
      void queryClient.invalidateQueries({
        queryKey: ["org", orgId, "compliance"],
      })
      void queryClient.invalidateQueries({
        queryKey: ["org", orgId, "readiness"],
      })
      void queryClient.invalidateQueries({
        queryKey: ["org", orgId, "actions"],
      })
      setReqTitle("")
      setShowAddForm(false)
      showSuccessToast("Compliance requirement created")
    },
    onError: handleError.bind(showErrorToast),
  })

  const uploadMutation = useMutation({
    mutationFn: ({ file, expiry }: { file: File; expiry: string }) => {
      if (!uploadTarget)
        throw new Error("Select a requirement before uploading")
      return ComplianceService.uploadAssetDocument({
        path: { org_id: orgId, asset_id: uploadTarget.assetId },
        body: {
          file,
          requirement_id: uploadTarget.requirementId,
          title: uploadTarget.title,
          ...(expiry
            ? { expiry_date: new Date(`${expiry}T23:59:59`).toISOString() }
            : {}),
        },
      })
    },
    onSuccess: () => {
      for (const key of [
        "compliance",
        "readiness",
        "asset-readiness",
        "actions",
        "documents",
      ]) {
        void queryClient.invalidateQueries({ queryKey: ["org", orgId, key] })
      }
      setUploadTarget(null)
      showSuccessToast("Evidence uploaded for verification")
    },
    onError: handleError.bind(showErrorToast),
  })
  const verifyMutation = useMutation({
    mutationFn: async ({
      docId,
      status,
    }: {
      docId: string
      status: "verified" | "rejected"
    }) =>
      ComplianceService.verifyAssetDocument({
        path: { org_id: orgId, doc_id: docId },
        body: {
          status,
          notes:
            status === "verified"
              ? "Verified in Compliance workspace"
              : "Rejected — please upload renewed evidence",
        },
      }),
    onSuccess: () => {
      void queryClient.invalidateQueries({
        queryKey: ["org", orgId, "compliance"],
      })
      void queryClient.invalidateQueries({
        queryKey: ["org", orgId, "readiness"],
      })
      void queryClient.invalidateQueries({
        queryKey: ["org", orgId, "actions"],
      })
      showSuccessToast("Document verification updated")
    },
    onError: handleError.bind(showErrorToast),
  })

  const summary = overviewQuery.data?.summary
  const allItems = overviewQuery.data?.items ?? []

  const priorityItems = useMemo(
    () =>
      allItems.filter(
        (i) =>
          i.state === "expired" ||
          i.state === "expiring_soon" ||
          i.state === "missing" ||
          i.state === "rejected",
      ),
    [allItems],
  )

  const filteredItems = useMemo(() => {
    const q = search.trim().toLowerCase()
    return allItems.filter((item) => {
      if (stateFilter !== "all" && item.state !== stateFilter) return false
      if (!q) return true
      return (
        item.asset_code.toLowerCase().includes(q) ||
        item.asset_name.toLowerCase().includes(q) ||
        item.requirement_title.toLowerCase().includes(q)
      )
    })
  }, [allItems, stateFilter, search])

  const hasFilters = stateFilter !== "all" || Boolean(search.trim())

  const motionProps = reduced
    ? {}
    : {
        initial: { opacity: 0, y: 6 },
        animate: { opacity: 1, y: 0 },
        transition: { duration: 0.22, ease: [0.22, 1, 0.36, 1] as const },
      }

  return (
    <motion.div className="min-w-0 space-y-5" {...motionProps}>
      <PageHeader
        title="Compliance & Document Vault"
        description={`Requirement evaluations, expiry monitoring, and verified evidence for ${activeOrg.name}.`}
        actions={
          canManageStructure ? (
            <Button
              size="sm"
              onClick={() => setShowAddForm((v) => !v)}
              className="gap-1.5"
            >
              <Plus className="size-4" aria-hidden="true" />
              {showAddForm ? "Close form" : "Add requirement"}
            </Button>
          ) : undefined
        }
      />

      {/* Selectable 2-col mobile / 4-col desktop KPI strip */}
      {summary ? (
        <div className="grid grid-cols-2 gap-2.5 xl:grid-cols-4">
          {KPI_STATES.map(({ state, label, Icon, iconWrap }) => {
            const isActive = stateFilter === state
            const count = summary[state]
            return (
              <button
                key={state}
                type="button"
                aria-pressed={isActive}
                onClick={() =>
                  setStateFilter((prev) => (prev === state ? "all" : state))
                }
                className={cn(
                  "flex min-h-[92px] flex-col justify-between rounded-xl border bg-card p-3.5 text-left transition-colors sm:p-4 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                  isActive
                    ? "border-primary ring-1 ring-primary/40 bg-primary/[0.04]"
                    : "border-border hover:border-primary/45",
                )}
              >
                <div className="flex items-center gap-2">
                  <span
                    className={cn(
                      "flex size-8 shrink-0 items-center justify-center rounded-lg border",
                      iconWrap,
                    )}
                  >
                    <Icon className="size-4" aria-hidden="true" />
                  </span>
                  <span className="text-xs font-medium leading-tight text-foreground sm:text-[13px]">
                    {label}
                  </span>
                </div>
                <strong
                  className="mt-2.5 text-2xl font-bold leading-none tabular-nums text-foreground sm:text-[28px]"
                  style={{ fontFamily: "var(--font-display)" }}
                >
                  {count}
                </strong>
              </button>
            )
          })}
        </div>
      ) : null}

      {/* Top composition row: Evidence distribution (7) + Expiring/expired priority queue (5) */}
      {summary ? (
        <div className="grid min-w-0 gap-4 lg:grid-cols-12">
          <Panel
            title="Evidence state distribution"
            description="Requirement-level counts across registered assets."
            className="min-w-0 lg:col-span-7"
          >
            <Distribution
              segments={[
                { label: "Valid", value: summary.valid, tone: "ready" },
                {
                  label: "Expiring soon",
                  value: summary.expiring_soon,
                  tone: "attention",
                },
                { label: "Expired", value: summary.expired, tone: "critical" },
                { label: "Missing", value: summary.missing, tone: "critical" },
                {
                  label: "Pending review",
                  value: summary.pending_verification,
                  tone: "indigo",
                },
                { label: "Rejected", value: summary.rejected, tone: "neutral" },
                ...(summary.not_applicable > 0
                  ? [
                      {
                        label: "Not applicable",
                        value: summary.not_applicable,
                        tone: "neutral" as const,
                      },
                    ]
                  : []),
              ]}
            />
            <p className="mt-3 border-t border-border/60 pt-2.5 text-[11px] text-muted-foreground">
              Evaluated requirement records (distinct from total asset count).
              Valid documents alone do not certify full operational readiness.
            </p>
          </Panel>

          <Panel
            title="Priority attention"
            description="Expired, expiring, missing, or rejected items."
            className="min-w-0 lg:col-span-5"
          >
            {priorityItems.length === 0 ? (
              <p className="text-xs text-muted-foreground">
                No expired, expiring, missing, or rejected requirements.
              </p>
            ) : (
              <ul className="divide-y divide-border">
                {priorityItems.slice(0, 4).map((item) => {
                  const badge = COMPLIANCE_BADGE[item.state]
                  const expiry = fmtDate(item.expiry_date)
                  return (
                    <li
                      key={`${item.asset_id}-${item.requirement_id}`}
                      className="flex items-start justify-between gap-2 py-2.5 first:pt-0 last:pb-0"
                    >
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <AlertTriangle
                            className={cn(
                              "size-3.5 shrink-0",
                              item.state === "expiring_soon"
                                ? "text-attention"
                                : "text-critical",
                            )}
                            aria-hidden="true"
                          />
                          <span className="truncate text-xs font-semibold text-foreground">
                            {item.requirement_title}
                          </span>
                        </div>
                        <p className="mt-0.5 truncate text-[11px] text-muted-foreground">
                          <span className="orbital-mono">
                            {item.asset_code}
                          </span>{" "}
                          · {item.asset_name}
                          {expiry ? ` · Exp ${expiry}` : ""}
                        </p>
                      </div>
                      <StatusBadge status={badge.status} label={badge.label} />
                    </li>
                  )
                })}
              </ul>
            )}
          </Panel>
        </div>
      ) : null}

      {/* Expandable Add Requirement form */}
      {canManageStructure && showAddForm ? (
        <form
          onSubmit={(e) => {
            e.preventDefault()
            createReqMutation.mutate()
          }}
          className="grid gap-3 rounded-xl border border-primary/35 bg-card p-4 md:grid-cols-[1.4fr_1fr_1.1fr_auto] md:items-end"
        >
          <div className="space-y-1.5">
            <Label htmlFor="req-title">Requirement title</Label>
            <Input
              id="req-title"
              placeholder="Annual Safety Inspection Certificate"
              value={reqTitle}
              onChange={(e) => setReqTitle(e.target.value)}
              required
            />
          </div>
          <div className="space-y-1.5">
            <Label>Type</Label>
            <Select
              value={reqType}
              onValueChange={(v) => setReqType(v as RequirementType)}
            >
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="safety_inspection">
                  Safety inspection
                </SelectItem>
                <SelectItem value="calibration">Calibration</SelectItem>
                <SelectItem value="operating_permit">
                  Operating permit
                </SelectItem>
                <SelectItem value="warranty">Warranty</SelectItem>
                <SelectItem value="insurance">Insurance</SelectItem>
                <SelectItem value="service_agreement">
                  Service agreement
                </SelectItem>
                <SelectItem value="commissioning">Commissioning</SelectItem>
                <SelectItem value="other">Other</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1.5">
            <Label>Scope</Label>
            <Select value={reqAssetId} onValueChange={setReqAssetId}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All organization assets</SelectItem>
                {(assetsQuery.data?.data ?? []).map((a) => (
                  <SelectItem key={a.id} value={a.id}>
                    {a.asset_code} · {a.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <LoadingButton type="submit" loading={createReqMutation.isPending}>
            <Plus className="size-4" aria-hidden="true" />
            Save
          </LoadingButton>
        </form>
      ) : null}

      {/* Filterable evidence table */}
      <section className="space-y-3 rounded-xl border border-border bg-card p-4 sm:p-5">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2
              className="text-base font-semibold text-foreground"
              style={{ fontFamily: "var(--font-display)" }}
            >
              Requirement evidence register
            </h2>
            <p className="text-xs tabular-nums text-muted-foreground">
              Showing {filteredItems.length} of {allItems.length} evaluations
            </p>
          </div>
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
            <div className="relative min-w-0 sm:w-[240px]">
              <Search
                className="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground"
                aria-hidden="true"
              />
              <Input
                placeholder="Search asset or requirement…"
                aria-label="Search compliance items"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="h-9 pl-8 text-xs"
              />
            </div>
            <Select value={stateFilter} onValueChange={setStateFilter}>
              <SelectTrigger className="h-9 w-full text-xs sm:w-[175px]">
                <SelectValue placeholder="Filter by state" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All states</SelectItem>
                <SelectItem value="missing">Missing</SelectItem>
                <SelectItem value="expired">Expired</SelectItem>
                <SelectItem value="expiring_soon">Expiring soon</SelectItem>
                <SelectItem value="pending_verification">
                  Pending review
                </SelectItem>
                <SelectItem value="rejected">Rejected</SelectItem>
                <SelectItem value="valid">Valid</SelectItem>
                <SelectItem value="not_applicable">Not applicable</SelectItem>
              </SelectContent>
            </Select>
            {hasFilters ? (
              <Button
                size="sm"
                variant="outline"
                onClick={() => {
                  setStateFilter("all")
                  setSearch("")
                }}
                className="h-9 gap-1 text-xs"
              >
                <X className="size-3.5" aria-hidden="true" />
                Clear
              </Button>
            ) : null}
          </div>
        </div>

        {overviewQuery.isLoading ? (
          <LoadingPanelSkeleton rows={5} />
        ) : overviewQuery.isError ? (
          <ErrorState onRetry={() => void overviewQuery.refetch()} />
        ) : filteredItems.length === 0 ? (
          <EmptyState
            icon={<ShieldCheck className="size-5" aria-hidden="true" />}
            title={
              allItems.length === 0
                ? "No compliance requirements configured"
                : "No matching compliance items"
            }
            description={
              allItems.length === 0
                ? "Add a compliance requirement to begin tracking verified evidence across assets."
                : "Clear your state or search filter to see all requirements."
            }
          />
        ) : (
          <div className="overflow-x-auto rounded-lg border border-border">
            <table className="w-full min-w-[720px] border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-border bg-muted/40 text-xs font-semibold text-muted-foreground">
                  <th className="px-4 py-2.5">Asset</th>
                  <th className="px-4 py-2.5">Requirement</th>
                  <th className="px-4 py-2.5">State</th>
                  <th className="px-4 py-2.5">Expiry</th>
                  <th className="px-4 py-2.5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {filteredItems.map((item) => {
                  const badge = COMPLIANCE_BADGE[item.state]
                  const expiry = fmtDate(item.expiry_date)
                  return (
                    <tr
                      key={`${item.asset_id}-${item.requirement_id}`}
                      {...evidence.target(
                        `compliance_requirement-${item.asset_id}-${item.requirement_id}`,
                      )}
                      className="data-[evidence=selected]:bg-teal-500/10 data-[evidence=selected]:ring-2 data-[evidence=selected]:ring-inset data-[evidence=selected]:ring-teal-600 hover:bg-accent/25"
                    >
                      <td className="px-4 py-3">
                        <RouterLink
                          to="/assets/$assetId"
                          params={{ assetId: item.asset_id }}
                          className="group inline-flex items-center gap-2 font-medium text-foreground hover:text-primary"
                        >
                          <span className="orbital-mono whitespace-nowrap shrink-0 rounded border border-border bg-muted/60 px-2 py-0.5 text-[11px]">
                            {item.asset_code}
                          </span>
                          <span className="truncate">{item.asset_name}</span>
                          <ExternalLink
                            className="size-3 shrink-0 opacity-50 group-hover:opacity-100"
                            aria-hidden="true"
                          />
                        </RouterLink>
                      </td>
                      <td className="px-4 py-3">
                        <p className="text-sm font-medium text-foreground">
                          {item.requirement_title}
                        </p>
                        <p className="text-xs text-muted-foreground">
                          {item.is_mandatory ? "Mandatory" : "Optional"}
                          {!item.document_id ? " · No file recorded" : ""}
                        </p>
                      </td>
                      <td className="px-4 py-3">
                        <StatusBadge
                          status={badge.status}
                          label={badge.label}
                        />
                      </td>
                      <td className="orbital-mono whitespace-nowrap px-4 py-3 text-xs tabular-nums text-muted-foreground">
                        {expiry ?? "—"}
                      </td>
                      <td className="px-4 py-3 text-right">
                        <div className="inline-flex items-center gap-1.5">
                          {canUpload && !item.document_id && (
                            <Button
                              size="sm"
                              variant="outline"
                              onClick={() =>
                                setUploadTarget({
                                  assetId: item.asset_id,
                                  requirementId: item.requirement_id,
                                  title: item.requirement_title,
                                })
                              }
                            >
                              Upload evidence
                            </Button>
                          )}
                          {canManageStructure &&
                          item.document_id &&
                          item.state === "pending_verification" ? (
                            <>
                              <Button
                                size="sm"
                                variant="outline"
                                className="h-7 text-xs"
                                onClick={() =>
                                  verifyMutation.mutate({
                                    docId: item.document_id!,
                                    status: "verified",
                                  })
                                }
                              >
                                <Check className="size-3" aria-hidden="true" />
                                Verify
                              </Button>
                              <Button
                                size="sm"
                                variant="ghost"
                                className="h-7 text-xs text-critical"
                                onClick={() =>
                                  verifyMutation.mutate({
                                    docId: item.document_id!,
                                    status: "rejected",
                                  })
                                }
                              >
                                <X className="size-3" aria-hidden="true" />
                                Reject
                              </Button>
                            </>
                          ) : null}
                          <Button
                            asChild
                            size="sm"
                            variant="outline"
                            className="h-7 text-xs"
                          >
                            <RouterLink
                              to="/assets/$assetId"
                              params={{ assetId: item.asset_id }}
                            >
                              Open passport
                            </RouterLink>
                          </Button>
                        </div>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
      <Dialog
        open={Boolean(uploadTarget)}
        onOpenChange={(open) => {
          if (!open) setUploadTarget(null)
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Upload compliance evidence</DialogTitle>
            <DialogDescription>{uploadTarget?.title}</DialogDescription>
          </DialogHeader>
          <form
            className="space-y-4"
            onSubmit={(event) => {
              event.preventDefault()
              const values = new FormData(event.currentTarget)
              const file = values.get("file")
              if (file instanceof File && file.size > 0)
                uploadMutation.mutate({
                  file,
                  expiry: String(values.get("expiry") ?? ""),
                })
            }}
          >
            <div className="space-y-1.5">
              <Label htmlFor="evidence-file">Evidence file</Label>
              <Input
                id="evidence-file"
                name="file"
                type="file"
                accept="application/pdf,image/png,image/jpeg"
                required
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="evidence-expiry">
                Expiry date (if applicable)
              </Label>
              <Input id="evidence-expiry" name="expiry" type="date" />
            </div>
            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setUploadTarget(null)}
              >
                Cancel
              </Button>
              <LoadingButton type="submit" loading={uploadMutation.isPending}>
                Upload
              </LoadingButton>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </motion.div>
  )
}
