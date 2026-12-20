import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { createFileRoute, Link as RouterLink } from "@tanstack/react-router"
import { Archive, ArrowLeft, Pencil } from "lucide-react"
import { useState } from "react"

import { type AssetStatus, AssetsService, OrganizationsService } from "@/client"
import { AssetFormDialog } from "@/components/Assets/AssetFormDialog"
import { AssetQrCode } from "@/components/Assets/AssetQrCode"
import { PageHeader } from "@/components/Common/PageHeader"
import {
  EmptyState,
  ErrorState,
  LoadingPanelSkeleton,
} from "@/components/Common/StateFeedback"
import type { SemanticStatus } from "@/components/Common/StatusBadge"
import {
  AssetIdentityHeader,
  type LifecycleEvent,
  LifecycleTimeline,
} from "@/components/Orbital"
import { Button } from "@/components/ui/button"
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
        status={st.status}
        statusLabel={st.label}
        statusDetail={`Criticality: ${asset.criticality}`}
        qrSlot={<AssetQrCode assetId={asset.id} assetCode={asset.asset_code} />}
      />

      {/* Single clear navigation mechanism — no redundant orbit diagram */}
      <div className="rounded-xl border border-border bg-card p-5 orbital-shadow-subtle">
        <Tabs defaultValue="identity" className="space-y-4">
            <TabsList className="flex h-auto flex-wrap justify-start gap-1 bg-muted/70 p-1">
              <TabsTrigger value="identity">Identity & Specs</TabsTrigger>
              <TabsTrigger value="history">History</TabsTrigger>
              <TabsTrigger value="maintenance">Maintenance</TabsTrigger>
              <TabsTrigger value="compliance">Compliance</TabsTrigger>
              <TabsTrigger value="readiness">Readiness</TabsTrigger>
              <TabsTrigger value="costs">Costs</TabsTrigger>
            </TabsList>

            <TabsContent value="identity" className="space-y-5">
              <dl className="grid gap-4 text-sm sm:grid-cols-2">
                <div>
                  <dt className="text-xs text-muted-foreground">
                    Manufacturer
                  </dt>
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
                  <dt className="text-xs text-muted-foreground">
                    Serial Number
                  </dt>
                  <dd className="orbital-mono mt-0.5 font-medium text-foreground">
                    {asset.serial_number ?? "—"}
                  </dd>
                </div>
                <div>
                  <dt className="text-xs text-muted-foreground">
                    Purchase Cost
                  </dt>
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

            <TabsContent value="history">
              <LifecycleTimeline events={timelineEvents} />
            </TabsContent>

            <TabsContent value="maintenance">
              <EmptyState
                title="Maintenance module not yet enabled"
                description="Work orders, preventive schedules, and inspection records will appear here once the Lifecycle Operations module is activated."
              />
            </TabsContent>

            <TabsContent value="compliance">
              <EmptyState
                title="Compliance module not yet enabled"
                description="Certificates, regulatory documents, and expiry tracking will appear here once the Compliance & Document module is activated."
              />
            </TabsContent>

            <TabsContent value="readiness">
              <EmptyState
                title="Readiness intelligence not yet enabled"
                description="Deterministic readiness verdicts and rule-based evidence will appear here once the Readiness Engine is activated."
              />
            </TabsContent>

            <TabsContent value="costs">
              <EmptyState
                title="Cost intelligence not yet enabled"
                description="Total cost of ownership and repair-vs-replace analytics will appear here once Lifecycle Cost Intelligence is activated."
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
