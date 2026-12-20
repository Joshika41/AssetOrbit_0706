import { useQuery } from "@tanstack/react-query"
import {
  createFileRoute,
  Link as RouterLink,
  useNavigate,
} from "@tanstack/react-router"
import {
  Activity,
  AlertTriangle,
  ArrowRight,
  Building2,
  Cpu,
  Wrench,
} from "lucide-react"
import { motion, useReducedMotion } from "motion/react"
import {
  Bar,
  BarChart,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts"

import {
  type AssetStatus,
  AssetsService,
  LifecycleService,
  OrganizationsService,
  ReadinessService,
} from "@/client"
import { PageHeader } from "@/components/Common/PageHeader"
import { EmptyState } from "@/components/Common/StateFeedback"
import {
  type SemanticStatus,
  StatusBadge,
} from "@/components/Common/StatusBadge"
import { Button } from "@/components/ui/button"
import { useOrganization } from "@/contexts/OrganizationContext"

export const Route = createFileRoute("/_layout/")({
  component: Dashboard,
  head: () => ({
    meta: [{ title: "Overview — AssetOrbit" }],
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

const READINESS_COLORS = {
  Ready: "#10B981",
  Attention: "#F59E0B",
  "Not Ready": "#EF4444",
  "Insufficient Evidence": "#6366F1",
}

function Dashboard() {
  const navigate = useNavigate()
  const { activeOrg } = useOrganization()
  const orgId = activeOrg?.id
  const shouldReduceMotion = useReducedMotion()

  const { data: assetsData } = useQuery({
    queryKey: ["assets-overview", orgId],
    queryFn: async () => {
      const res = await AssetsService.listAssets({
        path: { org_id: orgId! },
        query: { limit: 100 },
      })
      return res.data
    },
    enabled: Boolean(orgId),
  })

  const { data: readinessData } = useQuery({
    queryKey: ["readiness-overview", orgId],
    queryFn: async () => {
      const res = await ReadinessService.getOrganizationReadiness({
        path: { org_id: orgId! },
      })
      return res.data
    },
    enabled: Boolean(orgId),
  })

  const { data: actionData } = useQuery({
    queryKey: ["actions-overview", orgId],
    queryFn: async () => {
      const res = await ReadinessService.getActionCentre({
        path: { org_id: orgId! },
      })
      return res.data
    },
    enabled: Boolean(orgId),
  })

  const { data: schedulesData } = useQuery({
    queryKey: ["schedules-overview", orgId],
    queryFn: async () => {
      const res = await LifecycleService.listPreventiveSchedules({
        path: { org_id: orgId! },
      })
      return res.data
    },
    enabled: Boolean(orgId),
  })

  const { data: sites } = useQuery({
    queryKey: ["sites-overview", orgId],
    queryFn: async () => {
      const res = await OrganizationsService.listSites({
        path: { org_id: orgId! },
      })
      return res.data
    },
    enabled: Boolean(orgId),
  })

  if (!orgId) {
    return (
      <EmptyState
        title="No organization selected"
        description="Select or create an organization to view operational command intelligence."
      />
    )
  }

  const assets = assetsData?.data ?? []
  const totalAssets = assetsData?.count ?? assets.length
  const readinessSummary = readinessData?.summary
  const operationalReady = readinessSummary?.ready ?? 0
  const retiredCount = readinessSummary?.not_applicable ?? 0
  const blockerCount = actionData?.blocker_count ?? 0
  const activeSchedules = (schedulesData?.data ?? []).filter((s) => s.is_active)

  const readinessChartData = readinessSummary
    ? [
        { name: "Ready", value: readinessSummary.ready },
        { name: "Attention", value: readinessSummary.attention_required },
        { name: "Not Ready", value: readinessSummary.not_ready },
        {
          name: "Insufficient Evidence",
          value: readinessSummary.insufficient_evidence,
        },
      ].filter((d) => d.value > 0)
    : []

  const lifecycleCounts = {
    Active: assets.filter((a) => a.status === "active").length,
    Maintenance: assets.filter((a) => a.status === "in_maintenance").length,
    Draft: assets.filter((a) => a.status === "draft").length,
    Retired: assets.filter((a) => a.status === "retired").length,
  }
  const lifecycleChartData = Object.entries(lifecycleCounts).map(
    ([name, count]) => ({ name, count }),
  )

  const siteList = sites?.data ?? []
  const siteMap = new Map(siteList.map((s) => [s.id, s.name]))
  const recentAssets = assets.slice(0, 5)

  const animProps = shouldReduceMotion
    ? {}
    : {
        initial: { opacity: 0, y: 8 },
        animate: { opacity: 1, y: 0 },
        transition: { duration: 0.22 },
      }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Overview"
        description={`Operational command centre for ${activeOrg?.name ?? "your organization"}.`}
        actions={
          <Button asChild size="sm">
            <RouterLink to="/assets">
              Open Asset Registry
              <ArrowRight className="ml-1.5 h-4 w-4" />
            </RouterLink>
          </Button>
        }
      />

      {/* 4 KPI Cards */}
      <motion.div
        {...animProps}
        className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4"
      >
        <div className="orbital-spotlight rounded-xl border border-border/70 bg-card p-5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
              Total Assets
            </span>
            <Cpu className="h-4 w-4 text-primary" />
          </div>
          <p className="mt-2 font-mono text-2xl font-semibold">{totalAssets}</p>
          <p className="mt-1 text-xs text-muted-foreground">
            {retiredCount} retired (excluded from readiness)
          </p>
        </div>

        <div className="orbital-spotlight rounded-xl border border-border/70 bg-card p-5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
              Operationally Ready
            </span>
            <Activity className="h-4 w-4 text-emerald-500" />
          </div>
          <p className="mt-2 font-mono text-2xl font-semibold">
            {operationalReady}
          </p>
          <p className="mt-1 text-xs text-muted-foreground">
            Verified against readiness-policy-v1
          </p>
        </div>

        <div className="orbital-spotlight rounded-xl border border-border/70 bg-card p-5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
              Critical Blockers
            </span>
            <AlertTriangle className="h-4 w-4 text-destructive" />
          </div>
          <p className="mt-2 font-mono text-2xl font-semibold">
            {blockerCount}
          </p>
          <p className="mt-1 text-xs text-muted-foreground">
            {actionData?.warning_count ?? 0} warning(s) in Action Centre
          </p>
        </div>

        <div className="orbital-spotlight rounded-xl border border-border/70 bg-card p-5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
              Active PM Schedules
            </span>
            <Wrench className="h-4 w-4 text-amber-500" />
          </div>
          <p className="mt-2 font-mono text-2xl font-semibold">
            {activeSchedules.length}
          </p>
          <p className="mt-1 text-xs text-muted-foreground">
            {siteList.length} site(s) configured
          </p>
        </div>
      </motion.div>

      {/* Charts Row: Readiness Donut + Lifecycle Distribution */}
      <div className="grid gap-6 lg:grid-cols-2">
        <div className="rounded-xl border border-border/70 bg-card p-5">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-base font-semibold">
                Operational Readiness Distribution
              </h2>
              <p className="text-xs text-muted-foreground">
                Excludes {retiredCount} retired asset(s)
              </p>
            </div>
            <RouterLink
              to="/readiness"
              className="text-xs font-medium text-primary hover:underline"
            >
              View Readiness →
            </RouterLink>
          </div>
          <div className="mt-4 h-60 w-full">
            {readinessChartData.length === 0 ? (
              <div className="flex h-full items-center justify-center text-sm text-muted-foreground">
                No readiness data available yet.
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={readinessChartData}
                    dataKey="value"
                    nameKey="name"
                    cx="50%"
                    cy="50%"
                    innerRadius={55}
                    outerRadius={85}
                    paddingAngle={3}
                  >
                    {readinessChartData.map((entry) => (
                      <Cell
                        key={entry.name}
                        fill={
                          READINESS_COLORS[
                            entry.name as keyof typeof READINESS_COLORS
                          ] ?? "#64748B"
                        }
                      />
                    ))}
                  </Pie>
                  <Tooltip />
                </PieChart>
              </ResponsiveContainer>
            )}
          </div>
        </div>

        <div className="rounded-xl border border-border/70 bg-card p-5">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-base font-semibold">
                Asset Lifecycle Status
              </h2>
              <p className="text-xs text-muted-foreground">
                Persisted inventory distribution
              </p>
            </div>
            <Building2 className="h-4 w-4 text-muted-foreground" />
          </div>
          <div className="mt-4 h-60 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={lifecycleChartData}>
                <XAxis dataKey="name" tick={{ fontSize: 12 }} />
                <YAxis allowDecimals={false} tick={{ fontSize: 12 }} />
                <Tooltip />
                <Bar dataKey="count" fill="#4F46E5" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Action Queue + Upcoming Maintenance */}
      <div className="grid gap-6 lg:grid-cols-2">
        <div className="rounded-xl border border-border/70 bg-card p-5">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-semibold">Prioritized Action Queue</h2>
            <RouterLink
              to="/readiness"
              className="text-xs font-medium text-primary hover:underline"
            >
              Action Centre →
            </RouterLink>
          </div>
          <div className="mt-3 space-y-2.5">
            {(actionData?.items ?? []).slice(0, 5).map((item) => (
              <div
                key={`${item.record_type}-${item.record_id}`}
                className="flex items-start justify-between gap-3 rounded-lg border border-border/60 p-3 text-sm"
              >
                <div>
                  <p className="font-medium">
                    <span className="font-mono text-xs text-primary">
                      {item.asset_code}
                    </span>{" "}
                    — {item.title}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    {item.recommended_action}
                  </p>
                </div>
                <StatusBadge
                  status={item.severity === "blocker" ? "critical" : "attention"}
                  label={item.severity}
                />
              </div>
            ))}
            {(actionData?.items ?? []).length === 0 && (
              <p className="text-sm text-muted-foreground">
                No prioritized actions pending.
              </p>
            )}
          </div>
        </div>

        <div className="rounded-xl border border-border/70 bg-card p-5">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-semibold">
              Upcoming & Overdue Maintenance
            </h2>
            <RouterLink
              to="/maintenance"
              className="text-xs font-medium text-primary hover:underline"
            >
              Maintenance →
            </RouterLink>
          </div>
          <div className="mt-3 space-y-2.5">
            {activeSchedules.slice(0, 5).map((sched) => (
              <div
                key={sched.id}
                className="flex items-center justify-between gap-3 rounded-lg border border-border/60 p-3 text-sm"
              >
                <div>
                  <p className="font-medium">{sched.title}</p>
                  <p className="text-xs text-muted-foreground">
                    Every {sched.interval_value} {sched.interval_unit}
                  </p>
                </div>
                <span className="font-mono text-xs text-muted-foreground">
                  Due {new Date(sched.next_due_date).toLocaleDateString()}
                </span>
              </div>
            ))}
            {activeSchedules.length === 0 && (
              <p className="text-sm text-muted-foreground">
                No active preventive schedules.
              </p>
            )}
          </div>
        </div>
      </div>

      {/* Compact Recent Assets Table */}
      <div className="rounded-xl border border-border/70 bg-card p-5">
        <div className="mb-3 flex items-center justify-between">
          <h2 className="text-base font-semibold">Recent Assets</h2>
          <RouterLink
            to="/assets"
            className="text-xs font-medium text-primary hover:underline"
          >
            All Assets →
          </RouterLink>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-border/70 text-xs uppercase text-muted-foreground">
              <tr>
                <th className="py-2 pr-4">Code</th>
                <th className="py-2 pr-4">Name</th>
                <th className="py-2 pr-4">Site</th>
                <th className="py-2 pr-4">Criticality</th>
                <th className="py-2">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border/50">
              {recentAssets.map((a) => (
                <tr
                  key={a.id}
                  onClick={() =>
                    navigate({
                      to: "/assets/$assetId",
                      params: { assetId: a.id },
                    })
                  }
                  className="cursor-pointer hover:bg-muted/40"
                >
                  <td className="py-2.5 pr-4 font-mono text-xs text-primary">
                    {a.asset_code}
                  </td>
                  <td className="py-2.5 pr-4 font-medium">{a.name}</td>
                  <td className="py-2.5 pr-4 text-muted-foreground">
                    {a.site_id ? (siteMap.get(a.site_id) ?? "Assigned") : "Unassigned"}
                  </td>
                  <td className="py-2.5 pr-4 capitalize">{a.criticality}</td>
                  <td className="py-2.5">
                    <StatusBadge
                      status={STATUS_BADGE[a.status].status}
                      label={STATUS_BADGE[a.status].label}
                    />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  )
}
