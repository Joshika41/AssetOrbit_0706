import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { createFileRoute, Link as RouterLink } from "@tanstack/react-router"
import { isAxiosError } from "axios"
import { Archive, ArrowLeft, ArrowRight, Pencil, Sparkles } from "lucide-react"
import { lazy, Suspense, useRef, useState } from "react"

import {
  type AssetStatus,
  AssetsService,
  CostsService,
  OrganizationsService,
  ReadinessService,
} from "@/client"
import { AssetFormDialog } from "@/components/Assets/AssetFormDialog"
import { AssetQrCode } from "@/components/Assets/AssetQrCode"
import { PageHeader } from "@/components/Common/PageHeader"
import {
  ErrorState,
  LoadingPanelSkeleton,
} from "@/components/Common/StateFeedback"
import type { SemanticStatus } from "@/components/Common/StatusBadge"
import {
  PassportCompliance,
  PassportMaintenance,
} from "@/components/Immersive/PassportRecords"
import {
  AssetIdentityHeader,
  type LifecycleEvent,
  LifecycleTimeline,
  OrbitBriefPanel,
} from "@/components/Orbital"
import { OrbitGraph } from "@/components/Orbital/OrbitGraph"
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

const AnatomyExplorer = lazy(
  () => import("@/components/Immersive/AnatomyExplorer"),
)

import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { useOrganization } from "@/contexts/OrganizationContext"
import useCustomToast from "@/hooks/useCustomToast"
import { handleError } from "@/utils"

export const Route = createFileRoute("/_layout/assets/$assetId")({
  component: DigitalAssetPassportPage,
  head: () => ({
    meta: [
      {
        title: "Digital Asset Passport — AssetOrbit",
      },
    ],
  }),
})

const STATUS_MAP: Record<
  AssetStatus,
  { status: SemanticStatus; label: string }
> = {
  active: { status: "ready", label: "Active" },
  in_maintenance: { status: "attention", label: "In Maintenance" },
  retired: { status: "neutral", label: "Retired" },
  draft: { status: "info", label: "Draft" },
}

function fmtDate(iso?: string | null) {
  if (!iso) return "—"
  return new Date(iso).toLocaleDateString(undefined, {
    year: "numeric",
    month: "short",
    day: "numeric",
  })
}

function fmtAssetDate(iso?: string | null) {
  return iso
    ? new Date(iso).toLocaleDateString(undefined, { timeZone: "UTC" })
    : "—"
}

function DigitalAssetPassportPage() {
  const { assetId } = Route.useParams()
  const queryClient = useQueryClient()
  const { activeOrg, canManageStructure } = useOrganization()
  const { showSuccessToast, showErrorToast } = useCustomToast()
  const [editOpen, setEditOpen] = useState(false)
  const [retirementBlocked, setRetirementBlocked] = useState<string | null>(
    null,
  )
  const [activeTab, setActiveTab] = useState("identity")
  const briefAnchorRef = useRef<HTMLDivElement | null>(null)

  const orgId = activeOrg?.id ?? ""

  const assetQuery = useQuery({
    queryKey: ["org", orgId, "asset", assetId],
    queryFn: async () =>
      (
        await AssetsService.getAsset({
          path: { org_id: orgId, asset_id: assetId },
        })
      ).data,
    enabled: Boolean(orgId),
  })

  const eventsQuery = useQuery({
    queryKey: ["org", orgId, "asset-events", assetId],
    queryFn: async () =>
      (
        await AssetsService.listAssetEvents({
          path: { org_id: orgId, asset_id: assetId },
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

  const deptsQuery = useQuery({
    queryKey: ["org", orgId, "departments"],
    queryFn: async () =>
      (await OrganizationsService.listDepartments({ path: { org_id: orgId } }))
        .data,
    enabled: Boolean(orgId),
  })

  const archiveMutation = useMutation({
    mutationFn: async () =>
      AssetsService.archiveAsset({
        path: { org_id: orgId, asset_id: assetId },
      }),
    onSuccess: (res) => {
      setRetirementBlocked(null)
      queryClient.invalidateQueries({
        queryKey: ["org", orgId, "asset", assetId],
      })
      queryClient.invalidateQueries({
        queryKey: ["org", orgId, "asset-events", assetId],
      })
      queryClient.invalidateQueries({ queryKey: ["org", orgId, "assets"] })
      showSuccessToast(`Archived ${res.data.asset_code}`)
    },
    onError: (error) => {
      if (
        isAxiosError<{ detail?: string }>(error) &&
        error.response?.status === 409
      ) {
        setRetirementBlocked(
          error.response.data.detail ??
            "Close open work and transfers before retiring this asset.",
        )
      } else {
        handleError.call(showErrorToast, error)
      }
    },
  })

  if (!activeOrg) {
    return <LoadingPanelSkeleton rows={4} />
  }

  if (assetQuery.isLoading) {
    return <LoadingPanelSkeleton rows={6} />
  }

  if (assetQuery.isError || !assetQuery.data) {
    return (
      <div className="space-y-4">
        <Button asChild variant="ghost" size="sm">
          <RouterLink to="/assets">
            <ArrowLeft className="size-4" aria-hidden="true" />
            Back to Asset Registry
          </RouterLink>
        </Button>
        <ErrorState
          title="Asset passport unavailable"
          description="This asset could not be found in the active organization or you do not have permission to view it."
          onRetry={() => void assetQuery.refetch()}
        />
      </div>
    )
  }

  const asset = assetQuery.data
  const siteName =
    sitesQuery.data?.data.find((s) => s.id === asset.site_id)?.name ??
    "Unassigned site"
  const deptName =
    deptsQuery.data?.data.find((d) => d.id === asset.department_id)?.name ??
    "Unassigned department"
  const st = STATUS_MAP[asset.status]

  const timelineEvents: LifecycleEvent[] = (eventsQuery.data?.data ?? []).map(
    (e) => ({
      id: e.id,
      label:
        e.event_type === "registered"
          ? "Registered"
          : e.event_type === "archived"
            ? "Archived"
            : "Updated",
      dateLabel: fmtDate(e.created_at),
      detail: e.summary,
      state: e.event_type === "archived" ? "due" : "completed",
    }),
  )

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between gap-3">
        <Button asChild variant="ghost" size="sm" className="-ml-2">
          <RouterLink to="/assets">
            <ArrowLeft className="size-4" aria-hidden="true" />
            Asset Registry
          </RouterLink>
        </Button>
      </div>

      <PageHeader
        title="Digital Asset Passport"
        description="Verifiable asset identity, specifications, warranty, and lifecycle history."
        actions={
          <>
            <OrbitGraph assetId={asset.id} />
            <OrbitGraph simulation assetId={asset.id} />
            {canManageStructure && (
              <>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => setEditOpen(true)}
                >
                  <Pencil className="size-3.5" aria-hidden="true" />
                  Edit Asset
                </Button>
                {asset.status !== "retired" ? (
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={archiveMutation.isPending}
                    onClick={() => archiveMutation.mutate()}
                  >
                    <Archive className="size-3.5" aria-hidden="true" />
                    Archive
                  </Button>
                ) : null}
              </>
            )}
          </>
        }
      />

      {retirementBlocked && (
        <div
          role="alert"
          className="space-y-2 rounded-lg border border-border bg-card p-3 text-sm"
        >
          <p>{retirementBlocked}</p>
          <div className="flex flex-wrap gap-3">
            <RouterLink to="/maintenance" className="text-primary underline">
              Open Maintenance
            </RouterLink>
            <RouterLink to="/transfers" className="text-primary underline">
              Open Transfers
            </RouterLink>
          </div>
        </div>
      )}
      <AssetIdentityHeader
        name={asset.name}
        assetTag={asset.asset_code}
        site={`${siteName} · ${deptName}`}
        custodian={activeOrg.name}
        imageUrl={asset.photo_url ?? undefined}
        assetId={asset.id}
        orgId={orgId}
        status={st.status}
        statusLabel={st.label}
        statusDetail={`Criticality: ${asset.criticality}`}
        qrSlot={<AssetQrCode assetId={asset.id} assetCode={asset.asset_code} />}
      />

      {/* Single clear navigation mechanism — no redundant orbit diagram */}
      <div className="rounded-xl border border-border bg-card p-5 orbital-shadow-subtle">
        <Tabs
          key={`${orgId}:${assetId}`}
          value={activeTab}
          onValueChange={setActiveTab}
          className="space-y-4"
        >
          <TabsList className="flex h-auto flex-wrap justify-start gap-1 bg-muted/70 p-1">
            <TabsTrigger value="identity">Identity & Specs</TabsTrigger>
            <TabsTrigger value="anatomy">Anatomy</TabsTrigger>
            <TabsTrigger value="history">History</TabsTrigger>
            <TabsTrigger value="maintenance">Maintenance</TabsTrigger>
            <TabsTrigger value="compliance">Compliance</TabsTrigger>
            <TabsTrigger value="readiness">Readiness</TabsTrigger>
            <TabsTrigger value="costs">Costs</TabsTrigger>
          </TabsList>

          <TabsContent value="identity" className="space-y-5">
            {/* Compact OrbitBrief entry point -> jumps directly to Readiness tab & shared panel */}
            <div className="ao-titanium-edge flex flex-wrap items-center justify-between gap-3 rounded-lg border border-[#20C7B5]/35 bg-[#20C7B5]/[0.07] px-4 py-3 dark:bg-[linear-gradient(120deg,rgba(18,75,80,0.42)_0%,rgba(18,32,51,0.75)_100%)]">
              <div className="flex min-w-0 items-center gap-3">
                <span className="flex size-8 shrink-0 items-center justify-center rounded-lg border border-[#20C7B5]/40 bg-[#20C7B5]/15 text-[#124B50] dark:text-[#59BDB5]">
                  <Sparkles className="size-4" aria-hidden="true" />
                </span>
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-foreground">
                    OrbitBrief · Optional Gemini advisory
                  </p>
                  <p className="text-[11px] text-muted-foreground">
                    Summarize this asset's blockers and cost evidence on demand.
                  </p>
                </div>
              </div>
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => {
                  setActiveTab("readiness")
                  window.setTimeout(() => {
                    briefAnchorRef.current?.scrollIntoView({
                      behavior: "smooth",
                      block: "nearest",
                    })
                  }, 120)
                }}
                className="h-8 shrink-0 gap-1.5 border-[#20C7B5]/45 text-xs font-semibold hover:border-[#20C7B5]"
              >
                Explore OrbitBrief
                <ArrowRight className="size-3.5" aria-hidden="true" />
              </Button>
            </div>

            <dl className="grid gap-4 text-sm sm:grid-cols-2">
              <div>
                <dt className="text-xs text-muted-foreground">Manufacturer</dt>
                <dd className="mt-0.5 font-medium text-foreground">
                  {asset.manufacturer ?? "—"}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-muted-foreground">Model</dt>
                <dd className="mt-0.5 font-medium text-foreground">
                  {asset.model ?? "—"}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-muted-foreground">Serial Number</dt>
                <dd className="orbital-mono mt-0.5 font-medium text-foreground">
                  {asset.serial_number ?? "—"}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-muted-foreground">Purchase Cost</dt>
                <dd className="orbital-mono mt-0.5 font-medium text-foreground">
                  {asset.purchase_cost !== null &&
                  asset.purchase_cost !== undefined
                    ? `${asset.currency} ${asset.purchase_cost.toLocaleString()}`
                    : "—"}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-muted-foreground">
                  Acquisition Date
                </dt>
                <dd className="orbital-mono mt-0.5 text-foreground">
                  {fmtAssetDate(asset.acquisition_date)}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-muted-foreground">
                  Installation Date
                </dt>
                <dd className="orbital-mono mt-0.5 text-foreground">
                  {fmtAssetDate(asset.installation_date)}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-muted-foreground">
                  Warranty Expiry
                </dt>
                <dd className="orbital-mono mt-0.5 text-foreground">
                  {fmtAssetDate(asset.warranty_expiry)}
                </dd>
              </div>
            </dl>
            {asset.description ? (
              <div className="border-t border-border pt-3 text-sm text-muted-foreground">
                {asset.description}
              </div>
            ) : null}
          </TabsContent>

          <TabsContent value="anatomy">
            <Suspense fallback={<LoadingPanelSkeleton rows={4} />}>
              <AnatomyExplorer name={asset.name} assetCode={asset.asset_code} />
            </Suspense>
          </TabsContent>

          <TabsContent value="history">
            <LifecycleTimeline events={timelineEvents} />
          </TabsContent>

          <TabsContent value="maintenance">
            <PassportMaintenance orgId={orgId} assetId={assetId} />
          </TabsContent>

          <TabsContent value="compliance">
            <PassportCompliance orgId={orgId} assetId={assetId} />
          </TabsContent>

          <TabsContent value="readiness">
            <PassportReadinessSection
              orgId={orgId}
              assetId={assetId}
              briefAnchorRef={briefAnchorRef}
            />
          </TabsContent>

          <TabsContent value="costs">
            <PassportCostsSection
              orgId={orgId}
              assetId={assetId}
              canRecord={canManageStructure && asset.status !== "retired"}
            />
          </TabsContent>
        </Tabs>
      </div>

      <AssetFormDialog
        orgId={orgId}
        open={editOpen}
        onOpenChange={setEditOpen}
        asset={asset}
      />
    </div>
  )
}

function PassportReadinessSection({
  orgId,
  assetId,
  briefAnchorRef,
}: {
  orgId: string
  assetId: string
  briefAnchorRef?: React.RefObject<HTMLDivElement | null>
}) {
  const { data, isLoading, isError } = useQuery({
    queryKey: ["org", orgId, "asset-readiness", assetId],
    queryFn: async () => {
      const res = await ReadinessService.getAssetReadiness({
        path: { org_id: orgId, asset_id: assetId },
      })
      return res.data
    },
    enabled: Boolean(orgId && assetId),
  })

  if (isLoading) return <LoadingPanelSkeleton rows={3} />
  if (isError || !data) {
    return (
      <ErrorState
        title="Unable to load readiness assessment"
        description="Check your permissions or try again."
      />
    )
  }

  return (
    <div className="space-y-4">
      <div className="rounded-lg border border-border/70 bg-card p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <p className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
              Operational Readiness ({data.policy_version})
            </p>
            <h3 className="mt-1 text-lg font-semibold capitalize">
              {data.state.replace(/_/g, " ")}
            </h3>
          </div>
          <span className="text-xs text-muted-foreground">
            Evaluated {new Date(data.evaluated_at).toLocaleString()}
          </span>
        </div>
        <p className="mt-2 text-sm text-muted-foreground">{data.explanation}</p>
      </div>

      {data.blockers.length > 0 && (
        <div className="rounded-lg border border-destructive/40 bg-destructive/5 p-4">
          <h4 className="text-sm font-semibold text-destructive">
            Blockers ({data.blockers.length})
          </h4>
          <ul className="mt-2 space-y-2 text-sm">
            {data.blockers.map((b) => (
              <li
                key={`${b.record_type}-${b.record_id}`}
                className="flex flex-col"
              >
                <span className="font-medium">{b.title}</span>
                <span className="text-xs text-muted-foreground">
                  {b.detail} — {b.recommended_action}
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}

      {data.warnings.length > 0 && (
        <div className="rounded-lg border border-amber-500/40 bg-amber-500/5 p-4">
          <h4 className="text-sm font-semibold text-amber-600 dark:text-amber-400">
            Warnings ({data.warnings.length})
          </h4>
          <ul className="mt-2 space-y-2 text-sm">
            {data.warnings.map((w) => (
              <li
                key={`${w.record_type}-${w.record_id}`}
                className="flex flex-col"
              >
                <span className="font-medium">{w.title}</span>
                <span className="text-xs text-muted-foreground">
                  {w.detail} — {w.recommended_action}
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}

      {data.supporting_evidence.length > 0 && (
        <div className="rounded-lg border border-border/70 bg-card p-4">
          <h4 className="text-sm font-semibold">Supporting Evidence</h4>
          <ul className="mt-2 list-disc space-y-1 pl-5 text-sm text-muted-foreground">
            {data.supporting_evidence.map((item) => (
              <li key={item}>{item}</li>
            ))}
          </ul>
        </div>
      )}

      <div ref={briefAnchorRef}>
        <OrbitBriefPanel
          key={`${orgId}:${assetId}`}
          orgId={orgId}
          assetId={assetId}
          assetCode={data.asset_code}
          assetName={data.asset_name}
          readinessState={data.state}
          blockerCount={data.blockers.length}
          warningCount={data.warnings.length}
        />
      </div>
    </div>
  )
}

function PassportCostsSection({
  orgId,
  assetId,
  canRecord,
}: {
  orgId: string
  assetId: string
  canRecord: boolean
}) {
  const [expenseOpen, setExpenseOpen] = useState(false)
  const queryClient = useQueryClient()
  const { showSuccessToast, showErrorToast } = useCustomToast()
  const { data, isLoading, isError } = useQuery({
    queryKey: ["org", orgId, "asset-costs", assetId],
    queryFn: async () => {
      const res = await CostsService.getAssetCostBreakdown({
        path: { org_id: orgId, asset_id: assetId },
      })
      return res.data
    },
    enabled: Boolean(orgId && assetId),
  })
  const addExpense = useMutation({
    mutationFn: ({
      amount,
      description,
    }: {
      amount: string
      description: string
    }) =>
      CostsService.createAssetExpense({
        path: { org_id: orgId },
        body: {
          asset_id: assetId,
          amount,
          description,
          currency: data?.currency,
        },
      }),
    onSuccess: () => {
      void queryClient.invalidateQueries({
        queryKey: ["org", orgId, "asset-costs", assetId],
      })
      void queryClient.invalidateQueries({
        queryKey: ["org", orgId, "asset-events", assetId],
      })
      void queryClient.invalidateQueries({ queryKey: ["cost-summary", orgId] })
      setExpenseOpen(false)
      showSuccessToast("Expense recorded")
    },
    onError: handleError.bind(showErrorToast),
  })

  if (isLoading) return <LoadingPanelSkeleton rows={3} />
  if (isError || !data) {
    return (
      <ErrorState
        title="Unable to load asset cost breakdown"
        description="Check your permissions or try again."
      />
    )
  }

  return (
    <div className="space-y-4">
      {Boolean(data.other_currencies?.length) && (
        <p
          role="status"
          className="rounded-lg border border-border bg-card p-3 text-sm"
        >
          Historical expenses in {data.other_currencies?.join(", ")} are
          excluded from this asset-currency total. View the Costs workspace for
          separate currency totals.
        </p>
      )}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-lg border border-border/70 bg-card p-4">
          <p className="text-xs text-muted-foreground">Acquisition</p>
          <p className="mt-1 font-mono text-lg font-semibold">
            {data.acquisition_cost !== null
              ? `${data.currency} ${data.acquisition_cost}`
              : "Unrecorded"}
          </p>
        </div>
        <div className="rounded-lg border border-border/70 bg-card p-4">
          <p className="text-xs text-muted-foreground">Preventive Maint.</p>
          <p className="mt-1 font-mono text-lg font-semibold">
            {data.currency} {data.preventive_maintenance_cost}
          </p>
        </div>
        <div className="rounded-lg border border-border/70 bg-card p-4">
          <p className="text-xs text-muted-foreground">Corrective Repairs</p>
          <p className="mt-1 font-mono text-lg font-semibold">
            {data.currency} {data.corrective_repair_cost}
          </p>
        </div>
        <div className="rounded-lg border border-border/70 bg-card p-4">
          <p className="text-xs text-muted-foreground">Additional Expenses</p>
          <p className="mt-1 font-mono text-lg font-semibold">
            {data.currency} {data.other_expense_cost}
          </p>
        </div>
        <div className="rounded-lg border border-border/70 bg-card p-4">
          <p className="text-xs text-muted-foreground">Total Recorded</p>
          <p className="mt-1 font-mono text-lg font-semibold">
            {data.total_recorded_ownership_cost !== null
              ? `${data.currency} ${data.total_recorded_ownership_cost}`
              : "—"}
          </p>
        </div>
      </div>
      {canRecord && (
        <Button onClick={() => setExpenseOpen(true)}>Record expense</Button>
      )}
      <Dialog open={expenseOpen} onOpenChange={setExpenseOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Record asset expense</DialogTitle>
            <DialogDescription>
              Record an additional cost in {data.currency}.
            </DialogDescription>
          </DialogHeader>
          <form
            className="space-y-4"
            onSubmit={(event) => {
              event.preventDefault()
              const input = new FormData(event.currentTarget)
              addExpense.mutate({
                amount: String(input.get("amount")),
                description: String(input.get("description")).trim(),
              })
            }}
          >
            <div className="space-y-1.5">
              <Label htmlFor="expense-description">Description</Label>
              <Input
                id="expense-description"
                name="description"
                minLength={2}
                maxLength={300}
                required
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="expense-amount">Amount ({data.currency})</Label>
              <Input
                id="expense-amount"
                name="amount"
                type="number"
                min="0"
                step="0.01"
                required
              />
            </div>
            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setExpenseOpen(false)}
              >
                Cancel
              </Button>
              <LoadingButton type="submit" loading={addExpense.isPending}>
                Record expense
              </LoadingButton>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
      <div className="flex items-center justify-between rounded-lg border border-border/70 bg-card p-4 text-sm">
        <span className="text-muted-foreground">
          Recorded corrective work orders: {data.repair_frequency}
        </span>
        <RouterLink
          to="/costs"
          className="font-medium text-primary hover:underline"
        >
          Open Repair-vs-Replace Calculator →
        </RouterLink>
      </div>
    </div>
  )
}
