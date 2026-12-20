import { useQuery } from "@tanstack/react-query"
import {
  createFileRoute,
  Link as RouterLink,
  useNavigate,
} from "@tanstack/react-router"
import { Activity, ExternalLink } from "lucide-react"
import { useState } from "react"

import { ReadinessService, type ReadinessState } from "@/client"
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
  type PriorityActionItem,
  PriorityActionList,
} from "@/components/Orbital"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { useOrganization } from "@/contexts/OrganizationContext"

export const Route = createFileRoute("/_layout/readiness")({
  component: ReadinessPage,
  head: () => ({
    meta: [
      {
        title: "Readiness Intelligence — AssetOrbit",
      },
    ],
  }),
})

const READINESS_BADGE: Record<
  ReadinessState,
  { status: SemanticStatus; label: string }
> = {
  ready: { status: "ready", label: "Ready" },
  attention_required: { status: "attention", label: "Attention Required" },
  not_ready: { status: "critical", label: "Not Ready" },
  insufficient_evidence: { status: "info", label: "Insufficient Evidence" },
  not_applicable: { status: "neutral", label: "Not Applicable" },
}

function ReadinessPage() {
  const navigate = useNavigate()
  const { activeOrg } = useOrganization()
  const orgId = activeOrg?.id ?? ""
  const [stateFilter, setStateFilter] = useState("all")

  const readinessQuery = useQuery({
    queryKey: ["org", orgId, "readiness"],
    queryFn: async () =>
      (
        await ReadinessService.getOrganizationReadiness({
          path: { org_id: orgId },
        })
      ).data,
    enabled: Boolean(orgId),
  })

  const actionsQuery = useQuery({
    queryKey: ["org", orgId, "actions"],
    queryFn: async () =>
      (await ReadinessService.getActionCentre({ path: { org_id: orgId } }))
        .data,
    enabled: Boolean(orgId),
  })

  if (!activeOrg) {
    return (
      <EmptyState
        title="No active organization"
        description="Select an organization to view deterministic readiness intelligence."
      />
    )
  }

  const summary = readinessQuery.data?.summary
  const assets = (readinessQuery.data?.assets ?? []).filter((a) =>
    stateFilter === "all" ? true : a.state === stateFilter,
  )

  const actionItems: PriorityActionItem[] = (
    actionsQuery.data?.items ?? []
  ).map((item) => ({
    id: `${item.record_type}-${item.record_id}`,
    title: `${item.asset_code} · ${item.title}`,
    description: `${item.detail} — ${item.recommended_action}`,
    severity: item.severity === "blocker" ? "critical" : "attention",
    kind:
      item.record_type === "work_order" ||
      item.record_type === "preventive_schedule"
        ? "maintenance"
        : item.record_type === "compliance_requirement"
          ? "compliance"
          : "general",
    onSelect: () => void navigate({ to: item.destination_route as "/" }),
  }))

  return (
    <div className="space-y-6">
      <PageHeader
        title="Readiness Intelligence & Action Centre"
        description={`Deterministic, evidence-backed operational readiness for ${activeOrg.name} (${readinessQuery.data?.policy_version ?? "readiness-policy-v1"}).`}
      />

      {summary ? (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
          {[
            { label: "Ready", value: summary.ready },
            { label: "Attention Required", value: summary.attention_required },
            { label: "Not Ready", value: summary.not_ready },
            {
              label: "Insufficient Evidence",
              value: summary.insufficient_evidence,
            },
            { label: "Retired (N/A)", value: summary.not_applicable },
          ].map((stat) => (
            <div
              key={stat.label}
              className="rounded-xl border border-border bg-card px-4 py-3 orbital-shadow-subtle"
            >
              <p className="text-xs font-medium text-muted-foreground">
                {stat.label}
              </p>
              <p className="orbital-mono mt-1 text-2xl font-bold text-foreground">
                {stat.value}
              </p>
            </div>
          ))}
        </div>
      ) : null}

      <div className="grid gap-5 lg:grid-cols-[1fr_1.3fr]">
        <PriorityActionList
          title="Intelligent Action Centre"
          actions={actionItems.slice(0, 8)}
          emptyTitle="No active blockers or warnings"
          emptyDescription="All assessed assets are clear of overdue maintenance, open work orders, and compliance gaps."
        />

        <section className="space-y-4 rounded-xl border border-border bg-card p-5 orbital-shadow-subtle">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2
              className="text-base font-semibold tracking-[-0.01em] text-foreground"
              style={{ fontFamily: "var(--font-display)" }}
            >
              Asset Readiness Breakdown
            </h2>
            <Select value={stateFilter} onValueChange={setStateFilter}>
              <SelectTrigger className="h-8 w-[190px] text-xs">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All readiness states</SelectItem>
                <SelectItem value="not_ready">Not Ready</SelectItem>
                <SelectItem value="attention_required">
                  Attention Required
                </SelectItem>
                <SelectItem value="ready">Ready</SelectItem>
                <SelectItem value="insufficient_evidence">
                  Insufficient Evidence
                </SelectItem>
                <SelectItem value="not_applicable">
                  Not Applicable (Retired)
                </SelectItem>
              </SelectContent>
            </Select>
          </div>

          {readinessQuery.isLoading ? (
            <LoadingPanelSkeleton rows={5} />
          ) : readinessQuery.isError ? (
            <ErrorState onRetry={() => void readinessQuery.refetch()} />
          ) : assets.length === 0 ? (
            <EmptyState
              icon={<Activity className="size-5" aria-hidden="true" />}
              title="No matching assets"
              description="No assets match the selected readiness filter."
            />
          ) : (
            <div className="divide-y divide-border rounded-lg border border-border">
              {assets.map((asset) => {
                const badge = READINESS_BADGE[asset.state]
                return (
                  <div
                    key={asset.asset_id}
                    className="flex flex-wrap items-center justify-between gap-3 p-3.5 hover:bg-accent/30"
                  >
                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <RouterLink
                          to="/assets/$assetId"
                          params={{ assetId: asset.asset_id }}
                          className="inline-flex items-center gap-1.5 font-semibold text-foreground hover:text-primary"
                        >
                          <span className="orbital-mono rounded border border-border bg-muted/60 px-1.5 py-0.5 text-xs">
                            {asset.asset_code}
                          </span>
                          <span className="truncate">{asset.asset_name}</span>
                          <ExternalLink className="size-3 opacity-60" />
                        </RouterLink>
                      </div>
                      <p className="text-xs text-muted-foreground">
                        {asset.explanation}
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <StatusBadge status={badge.status} label={badge.label} />
                    </div>
                  </div>
                )
              })}
            </div>
          )}
        </section>
      </div>
    </div>
  )
}
