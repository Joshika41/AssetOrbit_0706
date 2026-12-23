import { useQuery } from "@tanstack/react-query"
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router"
import {
  ArrowRight,
  Boxes,
  CalendarClock,
  CheckCircle2,
  ShieldAlert,
  Sparkles,
  Wrench,
} from "lucide-react"
import {
  AssetsService,
  LifecycleService,
  OrganizationsService,
  ReadinessService,
} from "@/client"
import {
  EmptyState,
  ErrorState,
  LoadingPanelSkeleton,
} from "@/components/Common/StateFeedback"
import { StatusBadge } from "@/components/Common/StatusBadge"
import { PriorityActionList } from "@/components/Orbital"
import { sourceLink } from "@/components/Orbital/ActionCentre"
import {
  AssetVisual,
  InventoryDistribution,
  Metric,
  Panel,
  ReadinessDistribution,
} from "@/components/Orbital/Intelligence"
import { Button } from "@/components/ui/button"
import { useOrganization } from "@/contexts/OrganizationContext"

export const Route = createFileRoute("/_layout/")({
  component: Dashboard,
  head: () => ({ meta: [{ title: "Overview — AssetOrbit" }] }),
})

function Dashboard() {
  const { activeOrg, isLoading, isError, refetch } = useOrganization()
  const orgId = activeOrg?.id ?? ""
  const navigate = useNavigate()
  const assets = useQuery({
    queryKey: ["org", orgId, "assets", "overview"],
    queryFn: async () =>
      (
        await AssetsService.listAssets({
          path: { org_id: orgId },
          query: { limit: 5, sort_by: "updated_at" },
        })
      ).data,
    enabled: !!orgId,
  })
  const readiness = useQuery({
    queryKey: ["org", orgId, "readiness"],
    queryFn: async () =>
      (
        await ReadinessService.getOrganizationReadiness({
          path: { org_id: orgId },
        })
      ).data,
    enabled: !!orgId,
  })
  const actions = useQuery({
    queryKey: ["org", orgId, "actions"],
    queryFn: async () =>
      (await ReadinessService.getActionCentre({ path: { org_id: orgId } }))
        .data,
    enabled: !!orgId,
    staleTime: 0,
    refetchInterval: 60000,
  })
  const schedules = useQuery({
    queryKey: ["org", orgId, "overview-schedules"],
    queryFn: async () =>
      (
        await LifecycleService.listPreventiveSchedules({
          path: { org_id: orgId },
        })
      ).data,
    enabled: !!orgId,
  })
  const sites = useQuery({
    queryKey: ["org", orgId, "overview-sites"],
    queryFn: async () =>
      (await OrganizationsService.listSites({ path: { org_id: orgId } })).data,
    enabled: !!orgId,
  })
  if (isLoading) return <LoadingPanelSkeleton rows={6} />
  if (isError) return <ErrorState onRetry={refetch} />
  if (!activeOrg)
    return (
      <EmptyState
        title="No organization selected"
        description="Select or create an organization to view its operational dashboard."
      />
    )
  const portfolio = assets.data?.summary
  const rs = readiness.data?.summary
  const activeSchedules =
    schedules.data?.data
      .filter((s) => s.is_active)
      .sort((a, b) => a.next_due_date.localeCompare(b.next_due_date)) ?? []
  const today = new Date()
  const localDate = [
    today.getFullYear(),
    String(today.getMonth() + 1).padStart(2, "0"),
    String(today.getDate()).padStart(2, "0"),
  ].join("-")
  const siteMap = new Map(sites.data?.data.map((s) => [s.id, s.name]))
  const display = (
    q: { isLoading: boolean; isError: boolean },
    value: number | undefined,
  ) => (q.isError ? "—" : q.isLoading ? "…" : (value ?? "—"))
  return (
    <div className="space-y-4">
      <section className="ao-dashboard-hero">
        <div>
          <h1>Operational overview</h1>
          <p>{activeOrg.name} · Asset lifecycle and readiness</p>
        </div>
        <Button
          asChild
          className="shrink-0 bg-white text-[#16223b] hover:bg-slate-100"
        >
          <Link to="/assets">
            Asset registry <ArrowRight className="size-4" />
          </Link>
        </Button>
      </section>
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <Metric
          label="Total assets"
          value={display(assets, portfolio?.total)}
          detail={portfolio ? portfolio.retired + " retired" : undefined}
          icon={Boxes}
        />
        <Metric
          label="Operationally ready"
          value={display(readiness, rs?.ready)}
          detail={rs ? "Evidence-assessed assets" : undefined}
          icon={CheckCircle2}
          tone="ready"
        />
        <Metric
          label="Readiness blockers"
          value={display(actions, actions.data?.blocker_count)}
          detail={
            actions.data
              ? actions.data.warning_count +
                " warning" +
                (actions.data.warning_count === 1 ? "" : "s")
              : undefined
          }
          icon={ShieldAlert}
          tone="critical"
        />
        <Metric
          label="Active PM schedules"
          value={display(
            schedules,
            schedules.data ? activeSchedules.length : undefined,
          )}
          detail={
            schedules.data
              ? activeSchedules.filter(
                  (s) => s.next_due_date.slice(0, 10) < localDate,
                ).length + " overdue"
              : undefined
          }
          icon={Wrench}
          tone="attention"
        />
      </div>
      <div className="grid gap-4 xl:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)]">
        <Panel
          title="Operational readiness"
          description="Evidence-backed status by asset"
          action={
            <Link className="ao-section-link" to="/readiness">
              View readiness <ArrowRight className="size-3.5" />
            </Link>
          }
        >
          {readiness.isLoading ? (
            <LoadingPanelSkeleton rows={3} />
          ) : readiness.isError || !rs ? (
            <ErrorState
              title="Readiness unavailable"
              onRetry={() => void readiness.refetch()}
            />
          ) : (
            <ReadinessDistribution summary={rs} />
          )}
        </Panel>
        {actions.isLoading ? (
          <LoadingPanelSkeleton rows={4} />
        ) : actions.isError ? (
          <ErrorState
            title="Action Centre unavailable"
            onRetry={() => void actions.refetch()}
          />
        ) : (
          <PriorityActionList
            title="Priority actions"
            actions={(actions.data?.items ?? []).slice(0, 3).map((item) => ({
              id: `${item.asset_id}-${item.record_type}-${item.record_id}`,
              title: item.asset_code + " · " + item.title,
              description: `${item.priority.toUpperCase()} · ${item.recommended_action}`,
              severity: item.severity === "blocker" ? "critical" : "attention",
              kind:
                item.record_type === "work_order" ? "maintenance" : "general",
              onSelect: () => void navigate(sourceLink(item)),
            }))}
            headerAction={
              <Link to="/readiness" className="ao-section-link">
                All actions <ArrowRight className="size-3.5" />
              </Link>
            }
          />
        )}
      </div>
      <div className="grid gap-4 xl:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)]">
        <Panel
          title="Asset portfolio"
          description="Complete registered inventory"
          action={
            <Link to="/assets" className="ao-section-link">
              View assets
            </Link>
          }
        >
          {assets.isLoading ? (
            <LoadingPanelSkeleton rows={2} />
          ) : assets.isError || !portfolio ? (
            <ErrorState
              title="Inventory unavailable"
              onRetry={() => void assets.refetch()}
            />
          ) : (
            <>
              <p className="mb-4 text-3xl font-bold tracking-tight tabular-nums">
                {portfolio.total}
                <span className="ml-2 text-sm font-medium text-muted-foreground">
                  assets
                </span>
              </p>
              <InventoryDistribution summary={portfolio} />
            </>
          )}
        </Panel>
        <Panel
          title="Maintenance due"
          description="Upcoming and overdue preventive schedules"
          action={
            <Link to="/maintenance" className="ao-section-link">
              Maintenance
            </Link>
          }
        >
          {schedules.isLoading ? (
            <LoadingPanelSkeleton rows={3} />
          ) : schedules.isError ? (
            <ErrorState
              title="Schedules unavailable"
              onRetry={() => void schedules.refetch()}
            />
          ) : activeSchedules.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              No active schedules.
            </p>
          ) : (
            <div className="divide-y divide-border">
              {activeSchedules.slice(0, 3).map((s) => {
                const overdue = s.next_due_date.slice(0, 10) < localDate
                return (
                  <div key={s.id} className="flex items-center gap-3 py-2.5">
                    <span className="rounded-lg bg-muted p-2 text-muted-foreground">
                      <CalendarClock className="size-4" />
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-semibold">{s.title}</p>
                      <p className="text-xs text-muted-foreground">
                        {s.next_due_date.slice(0, 10)}
                      </p>
                    </div>
                    {overdue && (
                      <StatusBadge status="attention" label="Overdue" />
                    )}
                  </div>
                )
              })}
            </div>
          )}
        </Panel>
      </div>
      {/* OrbitBrief — discoverable optional Gemini advisory entry point (zero auto calls) */}
      <section
        aria-label="OrbitBrief operational intelligence"
        className="ao-titanium-edge flex flex-col gap-4 rounded-xl border border-border bg-card p-5 dark:border-[#20C7B5]/35 dark:bg-[linear-gradient(125deg,rgba(18,75,80,0.48)_0%,rgba(18,32,51,0.92)_58%,rgba(11,20,36,0.96)_100%)] sm:flex-row sm:items-center sm:justify-between"
      >
        <div className="flex min-w-0 items-start gap-3.5">
          <span className="flex size-10 shrink-0 items-center justify-center rounded-xl border border-[#20C7B5]/40 bg-[#20C7B5]/15 text-[#124B50] dark:text-[#59BDB5]">
            <Sparkles className="size-5" aria-hidden="true" />
          </span>
          <div className="min-w-0 space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <h2
                className="text-base font-semibold tracking-[-0.02em] text-foreground"
                style={{ fontFamily: "var(--font-display)" }}
              >
                OrbitBrief
              </h2>
              <span className="rounded-full border border-[#20C7B5]/40 bg-[#20C7B5]/12 px-2.5 py-0.5 text-[11px] font-semibold text-[#124B50] dark:text-[#59BDB5]">
                Optional Gemini advisory
              </span>
            </div>
            <p className="max-w-[68ch] text-xs leading-relaxed text-muted-foreground">
              Generate an on-demand, evidence-grounded summary of an asset's
              readiness blockers, warnings, and recorded costs. Gemini can
              highlight supporting evidence when configured.
            </p>
          </div>
        </div>
        <Link
          to="/readiness"
          className="inline-flex h-9 shrink-0 items-center justify-center gap-1.5 rounded-lg bg-primary px-4 text-xs font-semibold text-primary-foreground shadow-sm transition-colors hover:bg-primary/90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <Sparkles className="size-3.5" aria-hidden="true" />
          Explore OrbitBrief
          <ArrowRight className="size-3.5" aria-hidden="true" />
        </Link>
      </section>

      <Panel
        title="Recently updated assets"
        action={
          <Link to="/assets" className="ao-section-link">
            All assets <ArrowRight className="size-3.5" />
          </Link>
        }
      >
        {assets.isLoading ? (
          <LoadingPanelSkeleton rows={3} />
        ) : assets.isError ? (
          <ErrorState onRetry={() => void assets.refetch()} />
        ) : !assets.data?.data.length ? (
          <p className="text-sm text-muted-foreground">No assets registered.</p>
        ) : (
          <div className="divide-y divide-border">
            {assets.data.data.map((a) => (
              <Link
                key={a.id}
                to="/assets/$assetId"
                params={{ assetId: a.id }}
                className="ao-asset-row"
              >
                <AssetVisual
                  name={a.name}
                  photo={a.photo_url}
                  assetId={a.id}
                  orgId={orgId}
                  className="h-10 w-14 shrink-0"
                />
                <div className="min-w-0 flex-1">
                  <p className="font-semibold text-sm truncate">{a.name}</p>
                  <p className="text-xs text-muted-foreground">
                    {a.asset_code} ·{" "}
                    {a.site_id
                      ? (siteMap.get(a.site_id) ?? "Assigned site")
                      : "Unassigned site"}
                  </p>
                </div>
                <StatusBadge
                  status={
                    a.status === "active"
                      ? "ready"
                      : a.status === "in_maintenance"
                        ? "attention"
                        : a.status === "draft"
                          ? "info"
                          : "neutral"
                  }
                  label={
                    a.status === "in_maintenance"
                      ? "In maintenance"
                      : a.status.charAt(0).toUpperCase() + a.status.slice(1)
                  }
                />
                <ArrowRight className="size-4 text-muted-foreground shrink-0" />
              </Link>
            ))}
          </div>
        )}
      </Panel>
    </div>
  )
}
