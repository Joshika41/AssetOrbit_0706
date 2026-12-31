import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { createFileRoute, Link as RouterLink } from "@tanstack/react-router"
import {
  ArrowLeftRight,
  ArrowRight,
  Check,
  CheckCircle2,
  Clock,
  ExternalLink,
  PackageCheck,
  Search,
  X,
  XCircle,
} from "lucide-react"
import { motion, useReducedMotion } from "motion/react"
import { useMemo, useState } from "react"

import {
  AssetsService,
  LifecycleService,
  OrganizationsService,
  type TransferStatus,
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
import { cn } from "@/lib/utils"
import { handleError } from "@/utils"

export const Route = createFileRoute("/_layout/transfers")({
  component: TransfersPage,
  head: () => ({
    meta: [
      {
        title: "Asset Transfers — AssetOrbit",
      },
    ],
  }),
})

const TRANSFER_BADGE: Record<
  TransferStatus,
  { status: SemanticStatus; label: string; Icon: typeof Clock }
> = {
  pending: { status: "attention", label: "Pending approval", Icon: Clock },
  approved: { status: "info", label: "Approved", Icon: Check },
  completed: { status: "ready", label: "Completed", Icon: CheckCircle2 },
  cancelled: { status: "neutral", label: "Cancelled", Icon: XCircle },
  rejected: { status: "critical", label: "Rejected", Icon: XCircle },
}

const PIPELINE_STATES: ReadonlyArray<TransferStatus> = [
  "pending",
  "approved",
  "completed",
  "rejected",
  "cancelled",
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

function TransfersPage() {
  const { activeOrg } = useOrganization()
  if (!activeOrg) {
    return (
      <EmptyState
        title="No active organization"
        description="Select an organization to manage asset transfers."
      />
    )
  }
  return <TransfersWorkspace key={activeOrg.id} activeOrg={activeOrg} />
}

function TransfersWorkspace({
  activeOrg,
}: {
  activeOrg: { id: string; name: string; role: string }
}) {
  const queryClient = useQueryClient()
  const { showSuccessToast, showErrorToast } = useCustomToast()
  const reduced = useReducedMotion()

  const orgId = activeOrg.id
  const canApprove =
    activeOrg.role === "admin" ||
    activeOrg.role === "asset_manager" ||
    activeOrg.role === "department_manager"
  const canCancel =
    activeOrg.role === "admin" || activeOrg.role === "asset_manager"
  const canReceive =
    activeOrg.role === "admin" ||
    activeOrg.role === "asset_manager" ||
    activeOrg.role === "technician"

  const [statusFilter, setStatusFilter] = useState<string>("all")
  const [search, setSearch] = useState("")
  const [assetId, setAssetId] = useState("")
  const [toSiteId, setToSiteId] = useState("none")
  const [reason, setReason] = useState("")
  const [toDepartmentId, setToDepartmentId] = useState("none")
  const [cancelId, setCancelId] = useState<string | null>(null)
  const [cancelReason, setCancelReason] = useState("")

  const assetsQuery = useQuery({
    queryKey: ["org", orgId, "assets", "transfer-select"],
    queryFn: async () =>
      (
        await AssetsService.listAssets({
          path: { org_id: orgId },
          query: { limit: 100 },
        })
      ).data,
    enabled: Boolean(orgId),
  })

  const sitesQuery = useQuery({
    queryKey: ["org", orgId, "sites"],
    queryFn: async () =>
      (await OrganizationsService.listSites({ path: { org_id: orgId } })).data,
    enabled: Boolean(orgId),
  })

  const departmentsQuery = useQuery({
    queryKey: ["org", orgId, "departments"],
    queryFn: async () =>
      (await OrganizationsService.listDepartments({ path: { org_id: orgId } }))
        .data,
    enabled: canApprove,
  })
  const transfersQuery = useQuery({
    queryKey: ["org", orgId, "transfers"],
    queryFn: async () =>
      (await LifecycleService.listTransfers({ path: { org_id: orgId } })).data,
    enabled: Boolean(orgId),
  })

  const requestMutation = useMutation({
    mutationFn: async () =>
      LifecycleService.requestTransfer({
        path: { org_id: orgId },
        body: {
          asset_id: assetId,
          to_site_id: toSiteId === "none" ? null : toSiteId,
          to_department_id: toDepartmentId === "none" ? null : toDepartmentId,
          reason: reason.trim(),
        },
      }),
    onSuccess: () => {
      void queryClient.invalidateQueries({
        queryKey: ["org", orgId, "transfers"],
      })
      setReason("")
      setToSiteId("none")
      setToDepartmentId("none")
      showSuccessToast("Transfer requested")
    },
    onError: handleError.bind(showErrorToast),
  })

  const cancelMutation = useMutation({
    mutationFn: (transferId: string) =>
      LifecycleService.cancelTransfer({
        path: { org_id: orgId, transfer_id: transferId },
        body: { reason: cancelReason.trim() },
      }),
    onSuccess: () => {
      void queryClient.invalidateQueries({
        queryKey: ["org", orgId, "transfers"],
      })
      void queryClient.invalidateQueries({
        queryKey: ["org", orgId, "asset-events"],
      })
      setCancelId(null)
      showSuccessToast("Transfer cancelled")
    },
    onError: handleError.bind(showErrorToast),
  })
  const actionMutation = useMutation({
    mutationFn: async ({
      transferId,
      action,
    }: {
      transferId: string
      action: "approve" | "reject" | "receive"
    }) => {
      if (action === "approve") {
        return LifecycleService.approveTransfer({
          path: { org_id: orgId, transfer_id: transferId },
        })
      }
      if (action === "reject") {
        return LifecycleService.rejectTransfer({
          path: { org_id: orgId, transfer_id: transferId },
        })
      }
      return LifecycleService.receiveTransfer({
        path: { org_id: orgId, transfer_id: transferId },
      })
    },
    onSuccess: (_res, vars) => {
      void queryClient.invalidateQueries({
        queryKey: ["org", orgId, "transfers"],
      })
      void queryClient.invalidateQueries({ queryKey: ["org", orgId, "assets"] })
      void queryClient.invalidateQueries({ queryKey: ["org", orgId, "asset"] })
      void queryClient.invalidateQueries({
        queryKey: ["org", orgId, "asset-events"],
      })
      showSuccessToast(
        vars.action === "receive"
          ? "Transfer received"
          : vars.action === "approve"
            ? "Transfer approved"
            : "Transfer rejected",
      )
    },
    onError: handleError.bind(showErrorToast),
  })

  const allAssets = assetsQuery.data?.data ?? []
  const activeAssets = allAssets.filter((a) => a.status !== "retired")
  const assetById = useMemo(
    () => new Map(allAssets.map((a) => [a.id, a])),
    [allAssets],
  )
  const siteMap = useMemo(
    () => new Map((sitesQuery.data?.data ?? []).map((s) => [s.id, s.name])),
    [sitesQuery.data],
  )

  const transfers = transfersQuery.data?.data ?? []
  const selectedAsset = assetById.get(assetId)
  const isNoOpSite =
    Boolean(selectedAsset) &&
    (toSiteId === "none" || toSiteId === selectedAsset?.site_id) &&
    (toDepartmentId === "none" ||
      toDepartmentId === selectedAsset?.department_id)

  const filteredTransfers = useMemo(() => {
    const q = search.trim().toLowerCase()
    return transfers.filter((t) => {
      if (statusFilter !== "all" && t.status !== statusFilter) return false
      if (!q) return true
      const asset = assetById.get(t.asset_id)
      return (
        t.reason.toLowerCase().includes(q) ||
        (asset?.asset_code.toLowerCase().includes(q) ?? false) ||
        (asset?.name.toLowerCase().includes(q) ?? false)
      )
    })
  }, [transfers, statusFilter, search, assetById])

  const counts = {
    pending: transfers.filter((t) => t.status === "pending").length,
    approved: transfers.filter((t) => t.status === "approved").length,
    completed: transfers.filter((t) => t.status === "completed").length,
    cancelled: transfers.filter((t) => t.status === "cancelled").length,
    rejected: transfers.filter((t) => t.status === "rejected").length,
  }

  const hasFilters = statusFilter !== "all" || Boolean(search.trim())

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
        title="Asset Transfers"
        description={`Controlled site relocations, approval workflow, and receiving confirmation for ${activeOrg.name}.`}
      />

      {/* Selectable 2-col mobile / 4-col desktop pipeline KPI strip */}
      <div className="grid grid-cols-2 gap-2.5 xl:grid-cols-4">
        {PIPELINE_STATES.map((state) => {
          const meta = TRANSFER_BADGE[state]
          const isActive = statusFilter === state
          const Icon = meta.Icon
          return (
            <button
              key={state}
              type="button"
              aria-pressed={isActive}
              onClick={() =>
                setStatusFilter((prev) => (prev === state ? "all" : state))
              }
              className={cn(
                "flex min-h-[88px] flex-col justify-between rounded-xl border bg-card p-3.5 text-left transition-colors sm:p-4 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                isActive
                  ? "border-primary ring-1 ring-primary/40 bg-primary/[0.04]"
                  : "border-border hover:border-primary/45",
              )}
            >
              <div className="flex items-center gap-2 text-xs font-medium text-foreground">
                <Icon
                  className="size-4 text-muted-foreground"
                  aria-hidden="true"
                />
                <span>{meta.label}</span>
              </div>
              <strong
                className="mt-2 text-2xl font-bold tabular-nums text-foreground sm:text-[28px]"
                style={{ fontFamily: "var(--font-display)" }}
              >
                {transfersQuery.data ? counts[state] : "—"}
              </strong>
            </button>
          )
        })}
      </div>

      {transfersQuery.data && transfers.length > 0 ? (
        <Panel
          title="Transfer pipeline"
          description="Distribution of returned transfer records."
        >
          <Distribution
            segments={[
              {
                label: "Pending approval",
                value: counts.pending,
                tone: "attention",
              },
              { label: "Approved", value: counts.approved, tone: "indigo" },
              { label: "Completed", value: counts.completed, tone: "ready" },
              { label: "Rejected", value: counts.rejected, tone: "critical" },
              { label: "Cancelled", value: counts.cancelled, tone: "neutral" },
            ]}
          />
        </Panel>
      ) : null}

      {canApprove ? (
        <form
          onSubmit={(e) => {
            e.preventDefault()
            if (!assetId) return
            requestMutation.mutate()
          }}
          className="space-y-3 rounded-xl border border-border bg-card p-4 sm:p-5"
        >
          <div>
            <h2
              className="text-sm font-semibold text-foreground"
              style={{ fontFamily: "var(--font-display)" }}
            >
              Request transfer
            </h2>
            <p className="mt-0.5 text-xs text-muted-foreground">
              Select an active asset and a destination site or department.
              Unchanged assignments are rejected by the backend.
            </p>
          </div>
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3 sm:items-end">
            <div className="space-y-1.5">
              <Label htmlFor="transfer-asset">Asset</Label>
              <Select value={assetId} onValueChange={setAssetId}>
                <SelectTrigger id="transfer-asset">
                  <SelectValue placeholder="Select active asset" />
                </SelectTrigger>
                <SelectContent>
                  {activeAssets.map((a) => (
                    <SelectItem key={a.id} value={a.id}>
                      {a.asset_code} · {a.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label>Destination site</Label>
              <Select value={toSiteId} onValueChange={setToSiteId}>
                <SelectTrigger>
                  <SelectValue placeholder="Select site" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">Keep current site</SelectItem>
                  {(sitesQuery.data?.data ?? []).map((s) => (
                    <SelectItem key={s.id} value={s.id}>
                      {s.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="transfer-department">
                Destination department
              </Label>
              <Select value={toDepartmentId} onValueChange={setToDepartmentId}>
                <SelectTrigger id="transfer-department">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">Keep current department</SelectItem>
                  {(departmentsQuery.data?.data ?? []).map((department) => (
                    <SelectItem key={department.id} value={department.id}>
                      {department.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="transfer-reason">Reason</Label>
              <Input
                id="transfer-reason"
                placeholder="Production line reallocation"
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                required
              />
            </div>
            <LoadingButton type="submit" loading={requestMutation.isPending}>
              <ArrowLeftRight className="size-4" aria-hidden="true" />
              Request transfer
            </LoadingButton>
          </div>
          {selectedAsset ? (
            <div className="flex flex-wrap items-center gap-2 rounded-lg border border-border/70 bg-muted/30 px-3 py-2 text-xs text-muted-foreground">
              <span>Current site:</span>
              <strong className="text-foreground">
                {selectedAsset.site_id
                  ? (siteMap.get(selectedAsset.site_id) ?? "Assigned")
                  : "Unassigned"}
              </strong>
              <ArrowRight className="size-3.5" aria-hidden="true" />
              <span>Destination:</span>
              <strong className="text-foreground">
                {toSiteId === "none"
                  ? "Unchanged"
                  : (siteMap.get(toSiteId) ?? "Selected site")}
              </strong>
              {isNoOpSite ? (
                <span className="ml-1 text-attention">
                  Choose a different site or department to request a transfer.
                </span>
              ) : null}
            </div>
          ) : null}
        </form>
      ) : null}

      {/* Filter bar */}
      <section className="space-y-3 rounded-xl border border-border bg-card p-4 sm:p-5">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2
              className="text-base font-semibold text-foreground"
              style={{ fontFamily: "var(--font-display)" }}
            >
              Transfer queue & history
            </h2>
            <p className="text-xs tabular-nums text-muted-foreground">
              Showing {filteredTransfers.length} of {transfers.length} requests
            </p>
          </div>
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
            <div className="relative min-w-0 sm:w-[230px]">
              <Search
                className="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground"
                aria-hidden="true"
              />
              <Input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search asset or reason…"
                aria-label="Search transfers"
                className="h-9 pl-8 text-xs"
              />
            </div>
            <Select value={statusFilter} onValueChange={setStatusFilter}>
              <SelectTrigger className="h-9 w-full text-xs sm:w-[165px]">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All statuses</SelectItem>
                <SelectItem value="pending">Pending approval</SelectItem>
                <SelectItem value="approved">Approved</SelectItem>
                <SelectItem value="completed">Completed</SelectItem>
                <SelectItem value="rejected">Rejected</SelectItem>
                <SelectItem value="cancelled">Cancelled</SelectItem>
              </SelectContent>
            </Select>
            {hasFilters ? (
              <Button
                size="sm"
                variant="outline"
                onClick={() => {
                  setStatusFilter("all")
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

        {transfersQuery.isLoading ? (
          <LoadingPanelSkeleton rows={4} />
        ) : transfersQuery.isError ? (
          <ErrorState onRetry={() => void transfersQuery.refetch()} />
        ) : filteredTransfers.length === 0 ? (
          <EmptyState
            icon={<ArrowLeftRight className="size-5" aria-hidden="true" />}
            title={
              transfers.length === 0
                ? "No transfer requests"
                : "No matching transfers"
            }
            description={
              transfers.length === 0
                ? "Asset transfer requests, approvals, and receiving acknowledgments will appear here."
                : "Try clearing the status or search filter."
            }
          />
        ) : (
          <ul className="divide-y divide-border rounded-lg border border-border">
            {filteredTransfers.map((t) => {
              const badge = TRANSFER_BADGE[t.status]
              const asset = assetById.get(t.asset_id)
              const fromLabel = t.from_site_id
                ? (siteMap.get(t.from_site_id) ?? "Assigned site")
                : "Unassigned"
              const toLabel = t.to_site_id
                ? (siteMap.get(t.to_site_id) ?? "Destination site")
                : "Unchanged"
              const requestedAt = fmtDate(t.created_at)

              return (
                <li
                  key={t.id}
                  className="flex flex-col gap-3 p-4 lg:flex-row lg:items-center lg:justify-between"
                >
                  <div className="min-w-0 flex-1 space-y-2">
                    <div className="flex flex-wrap items-center gap-2">
                      {asset ? (
                        <RouterLink
                          to="/assets/$assetId"
                          params={{ assetId: asset.id }}
                          className="inline-flex items-center gap-1.5 text-sm font-semibold text-foreground hover:text-primary"
                        >
                          <span className="orbital-mono whitespace-nowrap rounded border border-border bg-muted/60 px-2 py-0.5 text-[11px]">
                            {asset.asset_code}
                          </span>
                          <span>{asset.name}</span>
                          <ExternalLink className="size-3 opacity-60" />
                        </RouterLink>
                      ) : (
                        <span className="text-sm font-semibold text-foreground">
                          Asset
                        </span>
                      )}
                      <StatusBadge status={badge.status} label={badge.label} />
                    </div>

                    {/* Visual Origin → Destination strip */}
                    <div className="flex flex-wrap items-center gap-2 text-xs">
                      <span className="rounded-md border border-border bg-muted/40 px-2.5 py-1 font-medium text-foreground">
                        {fromLabel}
                      </span>
                      <ArrowRight
                        className="size-3.5 shrink-0 text-muted-foreground"
                        aria-hidden="true"
                      />
                      <span className="rounded-md border border-primary/30 bg-primary/10 px-2.5 py-1 font-medium text-foreground">
                        {toLabel}
                      </span>
                      {requestedAt ? (
                        <span className="text-[11px] tabular-nums text-muted-foreground">
                          Requested {requestedAt}
                        </span>
                      ) : null}
                    </div>

                    <p className="text-xs text-muted-foreground">{t.reason}</p>
                    {t.cancellation_reason && (
                      <p className="text-xs text-muted-foreground">
                        Cancellation · {t.cancellation_reason}
                      </p>
                    )}
                  </div>

                  {/* Actions */}
                  <div className="flex shrink-0 flex-wrap items-center gap-2">
                    {t.status === "pending" && canApprove ? (
                      <>
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() =>
                            actionMutation.mutate({
                              transferId: t.id,
                              action: "approve",
                            })
                          }
                        >
                          <Check className="size-3.5" aria-hidden="true" />
                          Approve
                        </Button>
                        <Button
                          size="sm"
                          variant="ghost"
                          className="text-critical"
                          onClick={() =>
                            actionMutation.mutate({
                              transferId: t.id,
                              action: "reject",
                            })
                          }
                        >
                          <X className="size-3.5" aria-hidden="true" />
                          Reject
                        </Button>
                      </>
                    ) : null}
                    {t.status === "approved" && canReceive ? (
                      <Button
                        size="sm"
                        onClick={() =>
                          actionMutation.mutate({
                            transferId: t.id,
                            action: "receive",
                          })
                        }
                      >
                        <PackageCheck className="size-3.5" aria-hidden="true" />
                        Confirm receipt
                      </Button>
                    ) : null}
                    {t.status === "approved" && canCancel && (
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => {
                          setCancelReason("")
                          setCancelId(t.id)
                        }}
                      >
                        Cancel transfer
                      </Button>
                    )}
                    {t.status === "completed" ||
                    t.status === "rejected" ||
                    t.status === "cancelled" ? (
                      <span className="text-xs text-muted-foreground">
                        Read-only record
                      </span>
                    ) : null}
                  </div>
                </li>
              )
            })}
          </ul>
        )}
      </section>
      <Dialog
        open={Boolean(cancelId)}
        onOpenChange={(open) => {
          if (!open) setCancelId(null)
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Cancel approved transfer</DialogTitle>
            <DialogDescription>
              The asset stays where it is. The reason will appear in its
              history.
            </DialogDescription>
          </DialogHeader>
          <form
            className="space-y-4"
            onSubmit={(event) => {
              event.preventDefault()
              if (cancelId && cancelReason.trim().length >= 2)
                cancelMutation.mutate(cancelId)
            }}
          >
            <div className="space-y-1.5">
              <Label htmlFor="cancel-transfer-reason">
                Cancellation reason
              </Label>
              <Input
                id="cancel-transfer-reason"
                value={cancelReason}
                onChange={(event) => setCancelReason(event.target.value)}
                minLength={2}
                maxLength={500}
                required
              />
            </div>
            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setCancelId(null)}
              >
                Keep transfer
              </Button>
              <LoadingButton
                type="submit"
                loading={cancelMutation.isPending}
                disabled={cancelReason.trim().length < 2}
              >
                Confirm cancellation
              </LoadingButton>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </motion.div>
  )
}
