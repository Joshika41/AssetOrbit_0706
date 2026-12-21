import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { createFileRoute, Link as RouterLink } from "@tanstack/react-router"
import { Archive, ArrowLeft, Pencil } from "lucide-react"
import { lazy, Suspense, useState } from "react"

import {
  type AssetStatus,
  AssetsService,
  CostsService,
  type OrbitBriefPublic,
  OrganizationsService,
  ReadinessService,
  ReportingService,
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
} from "@/components/Orbital"
import { Button } from "@/components/ui/button"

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

function DigitalAssetPassportPage() {
  const { assetId } = Route.useParams()
  const queryClient = useQueryClient()
  const { activeOrg, canManageStructure } = useOrganization()
  const { showSuccessToast, showErrorToast } = useCustomToast()
  const [editOpen, setEditOpen] = useState(false)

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
      queryClient.invalidateQueries({
        queryKey: ["org", orgId, "asset", assetId],
      })
      queryClient.invalidateQueries({
        queryKey: ["org", orgId, "asset-events", assetId],
      })
      queryClient.invalidateQueries({ queryKey: ["org", orgId, "assets"] })
      showSuccessToast(`Archived ${res.data.asset_code}`)
    },
    onError: handleError.bind(showErrorToast),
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
          canManageStructure ? (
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
          ) : undefined
        }
      />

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
          key={orgId + ":" + assetId}
          defaultValue="identity"
          className="space-y-4"
        >
          <TabsList className="flex h-auto flex-wrap justify-start gap-1 bg-muted/70 p-1">
            <TabsTrigger value="identity">Identity & Specs</TabsTrigger>
            <TabsTrigger value="anatomy">3D Anatomy</TabsTrigger>
            <TabsTrigger value="history">History</TabsTrigger>
            <TabsTrigger value="maintenance">Maintenance</TabsTrigger>
            <TabsTrigger value="compliance">Compliance</TabsTrigger>
            <TabsTrigger value="readiness">Readiness</TabsTrigger>
            <TabsTrigger value="costs">Costs</TabsTrigger>
          </TabsList>

          <TabsContent value="identity" className="space-y-5">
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
                  {fmtDate(asset.acquisition_date)}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-muted-foreground">
                  Warranty Expiry
                </dt>
                <dd className="orbital-mono mt-0.5 text-foreground">
                  {fmtDate(asset.warranty_expiry)}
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
            <PassportReadinessSection orgId={orgId} assetId={assetId} />
          </TabsContent>

          <TabsContent value="costs">
            <PassportCostsSection orgId={orgId} assetId={assetId} />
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
}: {
  orgId: string
  assetId: string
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

      <OrbitBriefPanel
        key={orgId + ":" + assetId}
        orgId={orgId}
        assetId={assetId}
      />
    </div>
  )
}

function OrbitBriefPanel({
  orgId,
  assetId,
}: {
  orgId: string
  assetId: string
}) {
  const [brief, setBrief] = useState<OrbitBriefPublic | null>(null)
  const { showErrorToast } = useCustomToast()
  const briefMutation = useMutation({
    mutationFn: async () => {
      const res = await ReportingService.createAssetOrbitBrief({
        path: { org_id: orgId, asset_id: assetId },
      })
      return res.data
    },
    onSuccess: (d) => setBrief(d),
    onError: (err) =>
      showErrorToast(
        err instanceof Error ? err.message : "Unable to generate OrbitBrief",
      ),
  })

  return (
    <div className="rounded-lg border border-border/70 bg-card p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h4 className="text-sm font-semibold">OrbitBrief Advisory</h4>
          <p className="text-xs text-muted-foreground">
            On-demand explanation of recorded readiness and cost evidence. Does
            not change asset readiness.
          </p>
        </div>
        <Button
          size="sm"
          variant="outline"
          onClick={() => briefMutation.mutate()}
          disabled={briefMutation.isPending}
        >
          {briefMutation.isPending
            ? "Generating…"
            : brief
              ? "Refresh OrbitBrief"
              : "Generate OrbitBrief"}
        </Button>
      </div>
      {briefMutation.isPending && (
        <p role="status" className="mt-3 text-sm text-muted-foreground">
          Generating an evidence-based brief. The optional AI provider may take
          several seconds.
        </p>
      )}
      {brief && (
        <div className="mt-3 space-y-2 rounded-md border border-border/60 bg-muted/30 p-3 text-sm">
          <div className="flex items-center justify-between text-xs">
            <span className="rounded bg-primary/10 px-2 py-0.5 font-mono uppercase text-primary">
              {brief.mode === "gemini"
                ? `AI-Generated (${brief.model})`
                : "Rule-Based Fallback"}
            </span>
            <span className="text-muted-foreground">
              {new Date(brief.generated_at).toLocaleString()}
            </span>
          </div>
          <p>{brief.summary}</p>
          {brief.evidence_refs.length > 0 && (
            <div className="border-t border-border pt-2">
              <h5 className="text-xs font-semibold">Evidence references</h5>
              <ul className="mt-1 space-y-1 text-xs text-muted-foreground">
                {brief.evidence_refs.map((ref) => (
                  <li key={ref.record_type + ":" + ref.record_id}>
                    {ref.label}
                  </li>
                ))}
              </ul>
            </div>
          )}
          <p className="text-xs text-muted-foreground">{brief.disclaimer}</p>
        </div>
      )}
    </div>
  )
}

function PassportCostsSection({
  orgId,
  assetId,
}: {
  orgId: string
  assetId: string
}) {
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
          <p className="text-xs text-muted-foreground">Total Recorded</p>
          <p className="mt-1 font-mono text-lg font-semibold">
            {data.total_recorded_ownership_cost !== null
              ? `${data.currency} ${data.total_recorded_ownership_cost}`
              : "—"}
          </p>
        </div>
      </div>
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
