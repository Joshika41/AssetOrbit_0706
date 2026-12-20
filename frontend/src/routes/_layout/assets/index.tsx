import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { createFileRoute, useNavigate } from "@tanstack/react-router"
import {
  Archive,
  Building2,
  ChevronLeft,
  ChevronRight,
  Cpu,
  LayoutGrid,
  List,
  Pencil,
  Plus,
  Search,
} from "lucide-react"
import { useState } from "react"

import {
  type AssetCriticality,
  type AssetPublic,
  type AssetStatus,
  AssetsService,
  OrganizationsService,
} from "@/client"
import { AssetFormDialog } from "@/components/Assets/AssetFormDialog"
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
import {
  AssetVisual,
  InventoryDistribution,
  Metric,
  Panel,
} from "@/components/Orbital/Intelligence"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { useOrganization } from "@/contexts/OrganizationContext"
import useCustomToast from "@/hooks/useCustomToast"
import { handleError } from "@/utils"

export const Route = createFileRoute("/_layout/assets/")({
  component: AssetsRegistryPage,
  head: () => ({
    meta: [
      {
        title: "Assets — AssetOrbit",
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

const CRITICALITY_MAP: Record<
  AssetCriticality,
  { status: SemanticStatus; label: string }
> = {
  critical: { status: "critical", label: "Critical" },
  high: { status: "attention", label: "High" },
  medium: { status: "info", label: "Medium" },
  low: { status: "neutral", label: "Low" },
}

function AssetsRegistryPage() {
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const { activeOrg, canManageStructure } = useOrganization()
  const { showSuccessToast, showErrorToast } = useCustomToast()

  const [view, setView] = useState<"gallery" | "table">("gallery")
  const [search, setSearch] = useState("")
  const [categoryFilter, setCategoryFilter] = useState("all")
  const [siteFilter, setSiteFilter] = useState("all")
  const [departmentFilter, setDepartmentFilter] = useState("all")
  const [statusFilter, setStatusFilter] = useState("all")
  const [criticalityFilter, setCriticalityFilter] = useState("all")
  const [sortBy, setSortBy] = useState("updated_at")
  const [page, setPage] = useState(0)
  const limit = 15

  const [dialogOpen, setDialogOpen] = useState(false)
  const [editingAsset, setEditingAsset] = useState<AssetPublic | null>(null)

  const orgId = activeOrg?.id ?? ""

  const assetsQuery = useQuery({
    queryKey: [
      "org",
      orgId,
      "assets",
      {
        search,
        categoryFilter,
        siteFilter,
        departmentFilter,
        statusFilter,
        criticalityFilter,
        sortBy,
        page,
      },
    ],
    queryFn: async () =>
      (
        await AssetsService.listAssets({
          path: { org_id: orgId },
          query: {
            q: search.trim() || undefined,
            category_id: categoryFilter === "all" ? undefined : categoryFilter,
            site_id: siteFilter === "all" ? undefined : siteFilter,
            department_id:
              departmentFilter === "all" ? undefined : departmentFilter,
            status:
              statusFilter === "all"
                ? undefined
                : (statusFilter as AssetStatus),
            criticality:
              criticalityFilter === "all"
                ? undefined
                : (criticalityFilter as AssetCriticality),
            sort_by: sortBy,
            sort_dir: sortBy === "name" ? "asc" : "desc",
            skip: page * limit,
            limit,
          },
        })
      ).data,
    enabled: Boolean(orgId),
  })

  const categoriesQuery = useQuery({
    queryKey: ["org", orgId, "asset-categories"],
    queryFn: async () =>
      (await AssetsService.listAssetCategories({ path: { org_id: orgId } }))
        .data,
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
    mutationFn: async (assetId: string) =>
      AssetsService.archiveAsset({
        path: { org_id: orgId, asset_id: assetId },
      }),
    onSuccess: (res) => {
      queryClient.invalidateQueries({ queryKey: ["org", orgId, "assets"] })
      showSuccessToast(`Archived ${res.data.asset_code}`)
    },
    onError: handleError.bind(showErrorToast),
  })

  if (!activeOrg) {
    return (
      <div className="space-y-6">
        <PageHeader
          title="Asset Registry"
          description="Select or create an organization to manage physical assets."
        />
        <EmptyState
          icon={<Building2 className="size-5" aria-hidden="true" />}
          title="No active organization"
          description="Choose an organization from the sidebar or create one in Organization settings."
        />
      </div>
    )
  }

  const categoryMap = new Map(
    (categoriesQuery.data?.data ?? []).map((c) => [c.id, c.name]),
  )
  const siteMap = new Map(
    (sitesQuery.data?.data ?? []).map((s) => [s.id, s.name]),
  )

  const summary = assetsQuery.data?.summary
  const assets = assetsQuery.data?.data ?? []
  const totalFiltered = assetsQuery.data?.count ?? 0
  const totalPages = Math.max(1, Math.ceil(totalFiltered / limit))

  return (
    <div className="space-y-6">
      <PageHeader
        title="Asset Registry"
        description={`Physical assets and Digital Asset Passports for ${activeOrg.name}.`}
        actions={
          canManageStructure ? (
            <Button
              size="sm"
              onClick={() => {
                setEditingAsset(null)
                setDialogOpen(true)
              }}
            >
              <Plus className="size-4" aria-hidden="true" />
              Register Asset
            </Button>
          ) : undefined
        }
      />

      {summary && (
        <div className="grid gap-3 lg:grid-cols-[1fr_2fr]">
          <Metric
            label="Registered assets"
            value={summary.total}
            detail={summary.retired + " retired"}
          />
          <Panel title="Portfolio status">
            <InventoryDistribution summary={summary} />
          </Panel>
        </div>
      )}

      {/* Search & Filter Bar */}
      <div className="grid gap-3 rounded-xl border border-border bg-card p-4 orbital-shadow-subtle md:grid-cols-[1.5fr_repeat(5,1fr)]">
        <div className="relative">
          <Search
            className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
            aria-hidden="true"
          />
          <Input
            placeholder="Search code, name, serial..."
            value={search}
            onChange={(e) => {
              setSearch(e.target.value)
              setPage(0)
            }}
            className="pl-9"
          />
        </div>

        <Select
          value={categoryFilter}
          onValueChange={(v) => {
            setCategoryFilter(v)
            setPage(0)
          }}
        >
          <SelectTrigger>
            <SelectValue placeholder="Category" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All categories</SelectItem>
            {(categoriesQuery.data?.data ?? []).map((c) => (
              <SelectItem key={c.id} value={c.id}>
                {c.name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>

        <Select
          value={siteFilter}
          onValueChange={(v) => {
            setSiteFilter(v)
            setPage(0)
          }}
        >
          <SelectTrigger>
            <SelectValue placeholder="Site" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All sites</SelectItem>
            {(sitesQuery.data?.data ?? []).map((s) => (
              <SelectItem key={s.id} value={s.id}>
                {s.name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>

        <Select
          value={departmentFilter}
          onValueChange={(v) => {
            setDepartmentFilter(v)
            setPage(0)
          }}
        >
          <SelectTrigger>
            <SelectValue placeholder="Department" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All departments</SelectItem>
            {(deptsQuery.data?.data ?? []).map((d) => (
              <SelectItem key={d.id} value={d.id}>
                {d.name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>

        <Select
          value={statusFilter}
          onValueChange={(v) => {
            setStatusFilter(v)
            setPage(0)
          }}
        >
          <SelectTrigger>
            <SelectValue placeholder="Status" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All statuses</SelectItem>
            <SelectItem value="active">Active</SelectItem>
            <SelectItem value="in_maintenance">In Maintenance</SelectItem>
            <SelectItem value="draft">Draft</SelectItem>
            <SelectItem value="retired">Retired</SelectItem>
          </SelectContent>
        </Select>

        <Select
          value={criticalityFilter}
          onValueChange={(v) => {
            setCriticalityFilter(v)
            setPage(0)
          }}
        >
          <SelectTrigger>
            <SelectValue placeholder="Criticality" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All criticality</SelectItem>
            <SelectItem value="critical">Critical</SelectItem>
            <SelectItem value="high">High</SelectItem>
            <SelectItem value="medium">Medium</SelectItem>
            <SelectItem value="low">Low</SelectItem>
          </SelectContent>
        </Select>
      </div>

      {/* Table */}
      {assetsQuery.isLoading ? (
        <LoadingPanelSkeleton rows={6} />
      ) : assetsQuery.isError ? (
        <ErrorState onRetry={() => void assetsQuery.refetch()} />
      ) : assets.length === 0 ? (
        <EmptyState
          icon={<Cpu className="size-5" aria-hidden="true" />}
          title="No assets match your filters"
          description={
            canManageStructure
              ? "Register a new asset or adjust your search and filter criteria."
              : "No assets match the current filter criteria."
          }
        />
      ) : (
        <div className="overflow-hidden rounded-xl border border-border bg-card orbital-shadow-subtle">
          <div className="flex flex-wrap gap-3 items-center justify-between border-b border-border px-4 py-3 text-xs text-muted-foreground">
            <span>
              Showing{" "}
              <strong className="orbital-mono text-foreground">
                {assets.length}
              </strong>{" "}
              of{" "}
              <strong className="orbital-mono text-foreground">
                {totalFiltered}
              </strong>{" "}
              assets
            </span>
            <div className="flex items-center gap-2">
              <div className="flex gap-1 rounded-lg border border-border p-1">
                <Button
                  type="button"
                  variant={view === "gallery" ? "default" : "ghost"}
                  size="icon-sm"
                  aria-label="Gallery view"
                  aria-pressed={view === "gallery"}
                  onClick={() => setView("gallery")}
                >
                  <LayoutGrid className="size-4" />
                </Button>
                <Button
                  type="button"
                  variant={view === "table" ? "default" : "ghost"}
                  size="icon-sm"
                  aria-label="Table view"
                  aria-pressed={view === "table"}
                  onClick={() => setView("table")}
                >
                  <List className="size-4" />
                </Button>
              </div>
              <span>Sort by:</span>
              <Select value={sortBy} onValueChange={setSortBy}>
                <SelectTrigger className="h-7 w-[155px] text-xs">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="updated_at">Recently updated</SelectItem>
                  <SelectItem value="name">Name (A-Z)</SelectItem>
                  <SelectItem value="asset_code">Asset code</SelectItem>
                  <SelectItem value="criticality">Criticality</SelectItem>
                  <SelectItem value="status">Status</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>

          {view === "gallery" ? (
            <div className="grid gap-3 p-4 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4">
              {assets.map((asset) => (
                <article key={asset.id} className="ao-gallery-item">
                  <button
                    type="button"
                    className="block w-full text-left"
                    onClick={() =>
                      void navigate({
                        to: "/assets/$assetId",
                        params: { assetId: asset.id },
                      })
                    }
                  >
                    <AssetVisual
                      name={asset.name}
                      photo={asset.photo_url}
                      assetId={asset.id}
                      orgId={orgId}
                      illustrative
                      className="aspect-[16/7] w-full"
                    />
                    <div className="px-3 pt-3 pb-2">
                      <div className="flex flex-wrap justify-between gap-2">
                        <span className="text-xs font-mono text-primary">
                          {asset.asset_code}
                        </span>
                        <StatusBadge
                          status={STATUS_MAP[asset.status].status}
                          label={STATUS_MAP[asset.status].label}
                        />
                      </div>
                      <h2 className="mt-2 text-base font-bold leading-tight">
                        {asset.name}
                      </h2>
                      <p className="mt-1 text-xs text-muted-foreground">
                        {[asset.manufacturer, asset.model]
                          .filter(Boolean)
                          .join(" · ") || "No model recorded"}
                      </p>
                      <p className="mt-2 text-xs text-muted-foreground">
                        {asset.site_id
                          ? (siteMap.get(asset.site_id) ?? "Assigned site")
                          : "Unassigned site"}
                      </p>
                    </div>
                  </button>
                  <div className="flex flex-wrap justify-between items-center gap-2 border-t border-border px-3 py-2">
                    <StatusBadge
                      status={CRITICALITY_MAP[asset.criticality].status}
                      label={CRITICALITY_MAP[asset.criticality].label}
                    />
                    {canManageStructure && (
                      <div className="flex gap-1">
                        <Button
                          variant="ghost"
                          size="icon-sm"
                          aria-label={"Edit " + asset.asset_code}
                          onClick={() => {
                            setEditingAsset(asset)
                            setDialogOpen(true)
                          }}
                        >
                          <Pencil className="size-4" />
                        </Button>
                        {asset.status !== "retired" && (
                          <Button
                            variant="ghost"
                            size="icon-sm"
                            aria-label={"Archive " + asset.asset_code}
                            disabled={archiveMutation.isPending}
                            onClick={() => archiveMutation.mutate(asset.id)}
                          >
                            <Archive className="size-4" />
                          </Button>
                        )}
                      </div>
                    )}
                  </div>
                </article>
              ))}
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[780px] border-collapse text-left text-sm">
                <thead>
                  <tr className="border-b border-border bg-muted/40 text-xs font-semibold text-muted-foreground">
                    <th className="px-5 py-3">Asset</th>
                    <th className="px-4 py-3">Code</th>
                    <th className="px-4 py-3">Category</th>
                    <th className="px-4 py-3">Site</th>
                    <th className="px-4 py-3">Criticality</th>
                    <th className="px-4 py-3">Status</th>
                    {canManageStructure ? (
                      <th className="px-4 py-3 text-right">Actions</th>
                    ) : null}
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {assets.map((asset) => {
                    const st = STATUS_MAP[asset.status]
                    const cr = CRITICALITY_MAP[asset.criticality]
                    return (
                      <tr
                        key={asset.id}
                        onClick={() =>
                          void navigate({
                            to: "/assets/$assetId",
                            params: { assetId: asset.id },
                          })
                        }
                        className="cursor-pointer transition-colors hover:bg-accent/40"
                      >
                        <td className="px-5 py-3.5">
                          <div className="flex items-center gap-3">
                            <AssetVisual
                              name={asset.name}
                              photo={asset.photo_url}
                              assetId={asset.id}
                              orgId={orgId}
                              className="h-10 w-14 shrink-0"
                            />
                            <div className="min-w-0">
                              <p className="truncate font-semibold text-foreground">
                                {asset.name}
                              </p>
                              <p className="truncate text-xs text-muted-foreground">
                                {[asset.manufacturer, asset.model]
                                  .filter(Boolean)
                                  .join(" · ") || "—"}
                              </p>
                            </div>
                          </div>
                        </td>
                        <td className="px-4 py-3.5">
                          <span className="orbital-mono inline-flex rounded-md border border-border bg-muted/60 px-2 py-0.5 text-xs font-medium text-foreground">
                            {asset.asset_code}
                          </span>
                        </td>
                        <td className="px-4 py-3.5 text-xs text-muted-foreground">
                          {asset.category_id
                            ? (categoryMap.get(asset.category_id) ?? "—")
                            : "—"}
                        </td>
                        <td className="px-4 py-3.5 text-xs text-muted-foreground">
                          {asset.site_id
                            ? (siteMap.get(asset.site_id) ?? "—")
                            : "—"}
                        </td>
                        <td className="px-4 py-3.5">
                          <StatusBadge status={cr.status} label={cr.label} />
                        </td>
                        <td className="px-4 py-3.5">
                          <StatusBadge status={st.status} label={st.label} />
                        </td>
                        {canManageStructure ? (
                          <td
                            className="px-4 py-3.5 text-right"
                            onClick={(e) => e.stopPropagation()}
                            onKeyDown={(e) => e.stopPropagation()}
                          >
                            <div className="inline-flex items-center gap-1">
                              <Button
                                variant="ghost"
                                size="icon-sm"
                                aria-label={`Edit ${asset.asset_code}`}
                                onClick={() => {
                                  setEditingAsset(asset)
                                  setDialogOpen(true)
                                }}
                              >
                                <Pencil
                                  className="size-3.5"
                                  aria-hidden="true"
                                />
                              </Button>
                              {asset.status !== "retired" ? (
                                <Button
                                  variant="ghost"
                                  size="icon-sm"
                                  aria-label={`Archive ${asset.asset_code}`}
                                  disabled={archiveMutation.isPending}
                                  onClick={() =>
                                    archiveMutation.mutate(asset.id)
                                  }
                                  className="text-muted-foreground hover:text-attention"
                                >
                                  <Archive
                                    className="size-3.5"
                                    aria-hidden="true"
                                  />
                                </Button>
                              ) : null}
                            </div>
                          </td>
                        ) : null}
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          )}

          {totalPages > 1 ? (
            <div className="flex items-center justify-between border-t border-border px-5 py-3 text-xs text-muted-foreground">
              <span>
                Page {page + 1} of {totalPages}
              </span>
              <div className="flex items-center gap-1.5">
                <Button
                  variant="outline"
                  size="sm"
                  disabled={page === 0}
                  onClick={() => setPage((p) => Math.max(0, p - 1))}
                >
                  <ChevronLeft className="size-3.5" aria-hidden="true" />
                  Previous
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  disabled={page + 1 >= totalPages}
                  onClick={() => setPage((p) => p + 1)}
                >
                  Next
                  <ChevronRight className="size-3.5" aria-hidden="true" />
                </Button>
              </div>
            </div>
          ) : null}
        </div>
      )}

      <AssetFormDialog
        orgId={orgId}
        open={dialogOpen}
        onOpenChange={setDialogOpen}
        asset={editingAsset}
      />
    </div>
  )
}
