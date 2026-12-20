import { useQuery } from "@tanstack/react-query"
import {
  createFileRoute,
  Link as RouterLink,
  useNavigate,
} from "@tanstack/react-router"
import { ArrowRight, Building2, Cpu, Settings } from "lucide-react"

import {
  type AssetStatus,
  AssetsService,
  LifecycleService,
  OrganizationsService,
} from "@/client"
import { PageHeader } from "@/components/Common/PageHeader"
import { EmptyState } from "@/components/Common/StateFeedback"
import {
  type SemanticStatus,
  StatusBadge,
} from "@/components/Common/StatusBadge"
import { AssetTableLayout, type AssetTableRow } from "@/components/Orbital"
import { Button } from "@/components/ui/button"
import { useOrganization } from "@/contexts/OrganizationContext"
import useAuth from "@/hooks/useAuth"

export const Route = createFileRoute("/_layout/")({
  component: Dashboard,
  head: () => ({
    meta: [
      {
        title: "Overview — AssetOrbit",
      },
    ],
  }),
})

const STATUS_BADGE: Record<
  AssetStatus,
  { status: SemanticStatus; label: string }
> = {
  active: { status: "ready", label: "Active" },
  in_maintenance: { status: "attention", label: "In Maintenance" },
  retired: { status: "neutral", label: "Retired" },
  draft: { status: "info", label: "Draft" },
}

function Dashboard() {
  const navigate = useNavigate()
  const { user: currentUser } = useAuth()
  const { activeOrg } = useOrganization()
  const displayName =
    currentUser?.full_name || currentUser?.email || "Authenticated User"

  const orgId = activeOrg?.id ?? ""

  const assetsQuery = useQuery({
    queryKey: ["org", orgId, "assets", "overview"],
    queryFn: async () =>
      (
        await AssetsService.listAssets({
          path: { org_id: orgId },
          query: { limit: 5, sort_by: "updated_at", sort_dir: "desc" },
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

  const schedulesQuery = useQuery({
    queryKey: ["org", orgId, "preventive-schedules"],
    queryFn: async () =>
      (
        await LifecycleService.listPreventiveSchedules({
          path: { org_id: orgId },
        })
      ).data,
    enabled: Boolean(orgId),
  })

  const siteMap = new Map(
    (sitesQuery.data?.data ?? []).map((s) => [s.id, s.name]),
  )
  const nextScheduleByAsset = new Map<
    string,
    { nextDue: string; title: string }
  >()
  for (const s of schedulesQuery.data?.data ?? []) {
    if (!nextScheduleByAsset.has(s.asset_id)) {
      nextScheduleByAsset.set(s.asset_id, {
        nextDue: s.next_due_date,
        title: s.title,
      })
    }
  }

  const summary = assetsQuery.data?.summary
  const recentRows: AssetTableRow[] = (assetsQuery.data?.data ?? []).map(
    (a) => {
      const sched = nextScheduleByAsset.get(a.id)
      return {
        id: a.id,
        assetTag: a.asset_code,
        name: a.name,
        subtitle:
          [a.manufacturer, a.model].filter(Boolean).join(" · ") || undefined,
        location: a.site_id ? (siteMap.get(a.site_id) ?? "—") : "—",
        readinessStatus: STATUS_BADGE[a.status].status,
        readinessLabel: STATUS_BADGE[a.status].label,
        nextMaintenanceLabel: sched
          ? new Date(sched.nextDue).toLocaleDateString(undefined, {
              month: "short",
              day: "numeric",
              year: "numeric",
            })
          : undefined,
        nextMaintenanceDetail: sched?.title,
        onSelect: () =>
          void navigate({
            to: "/assets/$assetId",
            params: { assetId: a.id },
          }),
      }
    },
  )

  return (
    <div className="space-y-6">
      <PageHeader
        title="Overview"
        description={
          activeOrg
            ? `${activeOrg.name} · Signed in as ${displayName}`
            : `Signed in as ${displayName}`
        }
        meta={
          <StatusBadge
            status="info"
            label={currentUser?.is_superuser ? "Superuser" : "Active Session"}
          />
        }
        actions={
          <div className="flex items-center gap-2">
            <Button asChild variant="outline" size="sm">
              <RouterLink to="/settings">
                <Settings className="size-3.5" aria-hidden="true" />
                Account
              </RouterLink>
            </Button>
            {activeOrg ? (
              <Button asChild size="sm">
                <RouterLink to="/assets">
                  <Cpu className="size-3.5" aria-hidden="true" />
                  Asset Registry
                </RouterLink>
              </Button>
            ) : null}
          </div>
        }
      />

      {!activeOrg ? (
        <EmptyState
          icon={<Building2 className="size-5" aria-hidden="true" />}
          title="No active organization"
          description="Select or create an organization in Organization settings to view your asset fleet."
          action={
            <Button asChild size="sm">
              <RouterLink to="/organizations">Open Organizations</RouterLink>
            </Button>
          }
        />
      ) : (
        <>
          {/* Real organization-scoped asset counts */}
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {[
              { label: "Total assets", value: summary?.total ?? "—" },
              { label: "Active", value: summary?.active ?? "—" },
              {
                label: "In maintenance",
                value: summary?.in_maintenance ?? "—",
              },
              { label: "Retired", value: summary?.retired ?? "—" },
            ].map((stat) => (
              <div
                key={stat.label}
                className="rounded-xl border border-border bg-card px-5 py-4 orbital-shadow-subtle"
              >
                <p className="text-xs font-medium text-muted-foreground">
                  {stat.label}
                </p>
                <p className="orbital-mono mt-1.5 text-2xl font-bold text-foreground">
                  {stat.value}
                </p>
              </div>
            ))}
          </div>

          <AssetTableLayout
            title="Recent assets"
            description={`Latest registered and updated assets in ${activeOrg.name}.`}
            assets={recentRows}
            headerAction={
              <Button asChild variant="ghost" size="sm">
                <RouterLink to="/assets">
                  View all assets
                  <ArrowRight className="size-3.5" aria-hidden="true" />
                </RouterLink>
              </Button>
            }
          />
        </>
      )}
    </div>
  )
}
