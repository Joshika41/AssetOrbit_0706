import { useQuery } from "@tanstack/react-query"
import { createFileRoute, Link as RouterLink } from "@tanstack/react-router"
import {
  Activity,
  AlertTriangle,
  CalendarClock,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  ExternalLink,
  FileCheck2,
  HelpCircle,
  Search,
  ShieldAlert,
  Sparkles,
  Wrench,
  X,
} from "lucide-react"
import { motion, useReducedMotion } from "motion/react"
import { useEffect, useMemo, useRef, useState } from "react"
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
  type AssetReadinessPublic,
  type ReadinessFinding,
  ReadinessService,
  type ReadinessState,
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
import { Panel } from "@/components/Orbital/Intelligence"
import { OrbitBriefPanel } from "@/components/Orbital/OrbitBriefPanel"
import { OrbitGraph } from "@/components/Orbital/OrbitGraph"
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
import { cn } from "@/lib/utils"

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

const READINESS_META: Record<
  ReadinessState,
  {
    status: SemanticStatus
    label: string
    shortLabel: string
    chartColor: string
    iconWrap: string
    Icon: typeof CheckCircle2
  }
> = {
  ready: {
    status: "ready",
    label: "Ready",
    shortLabel: "Ready",
    chartColor: "var(--ready)",
    iconWrap: "border-ready-border bg-ready-bg text-ready",
    Icon: CheckCircle2,
  },
  attention_required: {
    status: "attention",
    label: "Attention required",
    shortLabel: "Attention",
    chartColor: "var(--attention)",
    iconWrap: "border-attention-border bg-attention-bg text-attention",
    Icon: AlertTriangle,
  },
  not_ready: {
    status: "critical",
    label: "Not ready",
    shortLabel: "Not ready",
    chartColor: "var(--critical)",
    iconWrap: "border-critical-border bg-critical-bg text-critical",
    Icon: ShieldAlert,
  },
  insufficient_evidence: {
    status: "info",
    label: "Insufficient evidence",
    shortLabel: "No evidence",
    chartColor: "var(--muted-foreground)",
    iconWrap: "border-border bg-muted text-muted-foreground",
    Icon: HelpCircle,
  },
  not_applicable: {
    status: "neutral",
    label: "Not applicable",
    shortLabel: "Retired",
    chartColor: "var(--muted-foreground)",
    iconWrap: "border-border bg-muted text-muted-foreground",
    Icon: Activity,
  },
}

const ELIGIBLE_STATES: ReadonlyArray<ReadinessState> = [
  "ready",
  "attention_required",
  "not_ready",
  "insufficient_evidence",
]

const RECORD_TYPE_LABELS: Record<string, string> = {
  work_order: "Work order",
  preventive_schedule: "Preventive schedule",
  compliance_requirement: "Compliance",
  inspection: "Inspection",
  asset: "Asset lifecycle",
}

function formatRecordType(type: string): string {
  return RECORD_TYPE_LABELS[type] ?? type.replace(/_/g, " ")
}

function formatPercent(count: number, total: number): string | null {
  if (total <= 0) return null
  return `${Math.round((count / total) * 100)}%`
}

function formatDateTime(iso?: string): string | null {
  if (!iso) return null
  const parsed = new Date(iso)
  if (Number.isNaN(parsed.getTime())) return null
  return parsed.toLocaleString(undefined, {
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  })
}

function formatDateOnly(iso?: string | null): string | null {
  if (!iso) return null
  const parsed = new Date(iso)
  if (Number.isNaN(parsed.getTime())) return iso
  return parsed.toLocaleDateString(undefined, {
    month: "short",
    day: "numeric",
    year: "numeric",
  })
}

function FindingTypeIcon({ recordType }: { recordType: string }) {
  switch (recordType) {
    case "work_order":
    case "preventive_schedule":
    case "inspection":
      return <Wrench className="size-3.5 shrink-0" aria-hidden="true" />
    case "compliance_requirement":
      return <FileCheck2 className="size-3.5 shrink-0" aria-hidden="true" />
    default:
      return <CalendarClock className="size-3.5 shrink-0" aria-hidden="true" />
  }
}

function ReadinessPage() {
  const { activeOrg } = useOrganization()
  if (!activeOrg) {
    return (
      <EmptyState
        title="No active organization"
        description="Select an organization to view deterministic readiness intelligence."
      />
    )
  }
  return <ReadinessWorkspace key={activeOrg.id} activeOrg={activeOrg} />
}

function ReadinessWorkspace({
  activeOrg,
}: {
  activeOrg: { id: string; name: string }
}) {
  const orgId = activeOrg.id
  const reduced = useReducedMotion()

  const [stateFilter, setStateFilter] = useState<string>("all")
  const [assetSearch, setAssetSearch] = useState("")
  const [actionSeverity, setActionSeverity] = useState<
    "all" | "blocker" | "warning"
  >("all")
  const [actionType, setActionType] = useState<string>("all")
  const [actionSearch, setActionSearch] = useState("")
  const [showAllActions, setShowAllActions] = useState(false)
  const [expandedActionId, setExpandedActionId] = useState<string | null>(null)
  const [expandedAssetId, setExpandedAssetId] = useState<string | null>(null)
  const [selectedBriefAssetId, setSelectedBriefAssetId] = useState<string>("")

  const orbitBriefContainerRef = useRef<HTMLDivElement | null>(null)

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

  const allAssets = readinessQuery.data?.assets ?? []
  const summary = readinessQuery.data?.summary
  const eligibleCount = summary
    ? summary.ready +
      summary.attention_required +
      summary.not_ready +
      summary.insufficient_evidence
    : 0

  const assessedCount = summary
    ? Math.max(0, eligibleCount - summary.insufficient_evidence)
    : 0

  // Default OrbitBrief selection to first non-retired asset with blockers/ready state
  useEffect(() => {
    if (allAssets.length === 0) return
    const exists = allAssets.some((a) => a.asset_id === selectedBriefAssetId)
    if (exists) return
    const preferred =
      allAssets.find((a) => a.state === "not_ready") ??
      allAssets.find((a) => a.state === "attention_required") ??
      allAssets.find((a) => a.state === "ready") ??
      allAssets[0]
    if (preferred) setSelectedBriefAssetId(preferred.asset_id)
  }, [allAssets, selectedBriefAssetId])

  const selectedBriefAsset: AssetReadinessPublic | undefined = useMemo(
    () => allAssets.find((a) => a.asset_id === selectedBriefAssetId),
    [allAssets, selectedBriefAssetId],
  )

  const filteredAssets = useMemo(() => {
    const query = assetSearch.trim().toLowerCase()
    return allAssets.filter((a) => {
      if (stateFilter !== "all" && a.state !== stateFilter) return false
      if (!query) return true
      return (
        a.asset_code.toLowerCase().includes(query) ||
        a.asset_name.toLowerCase().includes(query) ||
        a.explanation.toLowerCase().includes(query)
      )
    })
  }, [allAssets, stateFilter, assetSearch])

  const allActions: ReadinessFinding[] = actionsQuery.data?.items ?? []

  const availableRecordTypes = useMemo(() => {
    const seen = new Set<string>()
    for (const item of allActions) seen.add(item.record_type)
    return Array.from(seen)
  }, [allActions])

  const filteredActions = useMemo(() => {
    const query = actionSearch.trim().toLowerCase()
    return allActions.filter((item) => {
      if (actionSeverity !== "all" && item.severity !== actionSeverity) {
        return false
      }
      if (actionType !== "all" && item.record_type !== actionType) return false
      if (!query) return true
      return (
        item.asset_code.toLowerCase().includes(query) ||
        item.asset_name.toLowerCase().includes(query) ||
        item.title.toLowerCase().includes(query) ||
        item.detail.toLowerCase().includes(query)
      )
    })
  }, [allActions, actionSeverity, actionType, actionSearch])

  const visibleActions = showAllActions
    ? filteredActions
    : filteredActions.slice(0, 8)

  const toggleStateFilter = (state: string) => {
    setStateFilter((prev) => (prev === state ? "all" : state))
  }

  const handleSelectForOrbitBrief = (assetId: string) => {
    setSelectedBriefAssetId(assetId)
    orbitBriefContainerRef.current?.scrollIntoView({
      behavior: reduced ? "auto" : "smooth",
      block: "nearest",
    })
  }

  const evaluatedAtLabel = formatDateTime(
    readinessQuery.data?.evaluated_at ?? actionsQuery.data?.evaluated_at,
  )
  const policyVersion =
    readinessQuery.data?.policy_version ??
    actionsQuery.data?.policy_version ??
    "Policy unavailable"

  const chartData = summary
    ? ELIGIBLE_STATES.map((state) => ({
        state,
        label: READINESS_META[state].label,
        value: summary[state],
        color: READINESS_META[state].chartColor,
        share: formatPercent(summary[state], eligibleCount),
      }))
    : []

  const coverageChartData = summary
    ? [
        {
          name: "Coverage",
          assessed: assessedCount,
          insufficient: summary.insufficient_evidence,
        },
      ]
    : []

  const activeAssetFilterCount =
    (stateFilter !== "all" ? 1 : 0) + (assetSearch.trim() ? 1 : 0)

  const motionProps = reduced
    ? {}
    : {
        initial: { opacity: 0, y: 6 },
        animate: { opacity: 1, y: 0 },
        transition: { duration: 0.22, ease: [0.22, 1, 0.36, 1] as const },
      }

  return (
    <motion.div className="min-w-0 space-y-5" {...motionProps}>
      {/* Header + policy/as-of metadata */}
      <PageHeader
        title="Readiness Intelligence"
        description={`Evidence-backed operational readiness and prioritized actions for ${activeOrg.name}.`}
        actions={
          <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
            <OrbitGraph />
            <OrbitGraph simulation />
            <span className="orbital-mono inline-flex items-center rounded-md border border-border bg-card px-2.5 py-1.5 text-[11px] font-medium text-foreground">
              {policyVersion}
            </span>
            {evaluatedAtLabel ? (
              <span className="inline-flex items-center gap-1.5 rounded-md border border-border bg-card px-2.5 py-1.5 text-[11px] tabular-nums">
                <Clock
                  className="size-3.5 text-muted-foreground"
                  aria-hidden="true"
                />
                As of {evaluatedAtLabel}
              </span>
            ) : null}
          </div>
        }
      />

      {/* Row 1: 4 selectable deterministic readiness state KPIs */}
      <section aria-label="Readiness summary" className="space-y-2">
        {readinessQuery.isLoading ? (
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            {ELIGIBLE_STATES.map((s) => (
              <div
                key={s}
                className="h-[104px] animate-pulse rounded-xl border border-border bg-card"
              />
            ))}
          </div>
        ) : readinessQuery.isError ? (
          <ErrorState onRetry={() => void readinessQuery.refetch()} />
        ) : summary ? (
          <>
            <div className="grid gap-2.5 grid-cols-2 xl:grid-cols-4">
              {ELIGIBLE_STATES.map((state) => {
                const meta = READINESS_META[state]
                const count = summary[state]
                const share = formatPercent(count, eligibleCount)
                const isActive = stateFilter === state
                const Icon = meta.Icon

                return (
                  <button
                    key={state}
                    type="button"
                    aria-pressed={isActive}
                    aria-label={`Filter by ${meta.label}: ${count}${share ? ` (${share})` : ""}`}
                    onClick={() => toggleStateFilter(state)}
                    className={cn(
                      "group flex min-h-[94px] min-w-0 flex-col justify-between rounded-xl border bg-card p-3 sm:p-4 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                      isActive
                        ? "border-primary ring-1 ring-primary/40 bg-primary/[0.04]"
                        : "border-border hover:border-primary/45",
                    )}
                  >
                    <div className="flex w-full items-center justify-between gap-1.5">
                      <span className="flex min-w-0 items-center gap-2">
                        <span
                          className={cn(
                            "flex size-8 sm:size-9 shrink-0 items-center justify-center rounded-lg border",
                            meta.iconWrap,
                          )}
                        >
                          <Icon className="size-4" aria-hidden="true" />
                        </span>
                        <span className="text-xs sm:text-[13px] font-medium leading-tight text-foreground">
                          {meta.label}
                        </span>
                      </span>
                      {isActive ? (
                        <span className="hidden sm:inline-block shrink-0 rounded-full bg-primary/15 px-2 py-0.5 text-[11px] font-semibold text-primary">
                          Filtered
                        </span>
                      ) : null}
                    </div>
                    <div className="mt-2.5 flex items-baseline justify-between gap-1.5">
                      <strong
                        className="text-2xl sm:text-[28px] font-bold leading-none tabular-nums tracking-[-0.02em] text-foreground"
                        style={{ fontFamily: "var(--font-display)" }}
                      >
                        {count}
                      </strong>
                      <span className="text-[11px] sm:text-xs tabular-nums text-muted-foreground">
                        {share ?? "—"}
                      </span>
                    </div>
                  </button>
                )
              })}
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2 px-0.5 text-xs text-muted-foreground">
              <span>
                <strong className="tabular-nums text-foreground">
                  {eligibleCount}
                </strong>{" "}
                eligible non-retired {eligibleCount === 1 ? "asset" : "assets"}{" "}
                ·{" "}
                <strong className="tabular-nums text-foreground">
                  {summary.not_applicable}
                </strong>{" "}
                retired / not applicable excluded
              </span>
              <span className="tabular-nums">
                {actionsQuery.data ? (
                  <>
                    <strong className="text-critical">
                      {actionsQuery.data.blocker_count}
                    </strong>{" "}
                    {actionsQuery.data.blocker_count === 1
                      ? "blocker"
                      : "blockers"}{" "}
                    ·{" "}
                    <strong className="text-attention">
                      {actionsQuery.data.warning_count}
                    </strong>{" "}
                    {actionsQuery.data.warning_count === 1
                      ? "warning"
                      : "warnings"}{" "}
                    in queue
                  </>
                ) : (
                  "Loading action counts…"
                )}
              </span>
            </div>
          </>
        ) : null}
      </section>

      {/* Row 2: 5 / 3 / 4 Intelligence Composition */}
      <div className="grid min-w-0 gap-4 lg:grid-cols-12">
        {/* 5 cols: Readiness distribution */}
        <Panel
          title="Readiness distribution"
          description="Select a state to filter the breakdown below."
          className="min-w-0 lg:col-span-5"
        >
          {readinessQuery.isLoading ? (
            <LoadingPanelSkeleton rows={4} />
          ) : summary ? (
            <div className="grid min-w-0 items-center gap-3 xl:grid-cols-[156px_minmax(0,1fr)]">
              <div className="relative mx-auto h-[156px] w-[156px] shrink-0">
                {eligibleCount > 0 ? (
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Pie
                        data={chartData.filter((d) => d.value > 0)}
                        dataKey="value"
                        nameKey="label"
                        innerRadius="63%"
                        outerRadius="88%"
                        stroke="var(--card)"
                        strokeWidth={3}
                        paddingAngle={2}
                        isAnimationActive={!reduced}
                        animationDuration={380}
                        onClick={(_, index) => {
                          const target = chartData.filter((d) => d.value > 0)[
                            index
                          ]
                          if (target) toggleStateFilter(target.state)
                        }}
                      >
                        {chartData
                          .filter((d) => d.value > 0)
                          .map((d) => (
                            <Cell
                              key={d.state}
                              fill={d.color}
                              opacity={
                                stateFilter === "all" || stateFilter === d.state
                                  ? 1
                                  : 0.35
                              }
                              className="cursor-pointer outline-none"
                            />
                          ))}
                      </Pie>
                      <Tooltip
                        formatter={(val, name) => {
                          const num = Number(val)
                          const pct = formatPercent(num, eligibleCount)
                          return [pct ? `${num} (${pct})` : `${num}`, name]
                        }}
                        contentStyle={{
                          background: "var(--popover)",
                          border: "1px solid var(--border)",
                          borderRadius: 8,
                          color: "var(--foreground)",
                          fontSize: 12,
                        }}
                        itemStyle={{ color: "var(--foreground)" }}
                      />
                    </PieChart>
                  </ResponsiveContainer>
                ) : (
                  <div className="absolute inset-[14%] rounded-full border-[16px] border-muted" />
                )}
                <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center">
                  <strong className="text-2xl font-bold leading-none tabular-nums text-foreground">
                    {eligibleCount}
                  </strong>
                  <span className="mt-1 text-[11px] text-muted-foreground">
                    Eligible assets
                  </span>
                </div>
              </div>

              <div className="min-w-0 space-y-1">
                {chartData.map((d) => {
                  const isActive = stateFilter === d.state
                  return (
                    <button
                      key={d.state}
                      type="button"
                      aria-pressed={isActive}
                      onClick={() => toggleStateFilter(d.state)}
                      className={cn(
                        "flex min-h-9 w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-xs transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                        isActive
                          ? "bg-primary/12 text-foreground font-semibold"
                          : "text-foreground hover:bg-muted",
                      )}
                    >
                      <span
                        className="size-2.5 shrink-0 rounded-full"
                        style={{ background: d.color }}
                        aria-hidden="true"
                      />
                      <span className="min-w-0 flex-1 leading-tight">
                        {d.label}
                      </span>
                      <span className="shrink-0 tabular-nums text-muted-foreground">
                        {d.share ?? "—"}
                      </span>
                      <strong className="w-5 shrink-0 text-right tabular-nums text-foreground">
                        {d.value}
                      </strong>
                    </button>
                  )
                })}
              </div>
            </div>
          ) : null}
        </Panel>

        {/* 3 cols: Evidence coverage */}
        <Panel
          title="Evidence coverage"
          description="Evaluated deterministic records."
          className="flex min-w-0 flex-col justify-between lg:col-span-3"
        >
          {readinessQuery.isLoading ? (
            <LoadingPanelSkeleton rows={3} />
          ) : summary ? (
            <div className="flex flex-1 flex-col justify-between gap-4">
              <div className="space-y-3">
                <div className="flex items-baseline justify-between gap-2">
                  <strong
                    className="text-3xl font-bold leading-none tabular-nums text-foreground"
                    style={{ fontFamily: "var(--font-display)" }}
                  >
                    {assessedCount}
                    <span className="ml-1 text-base font-medium text-muted-foreground">
                      / {eligibleCount}
                    </span>
                  </strong>
                  <span className="text-xs font-medium tabular-nums text-muted-foreground">
                    {eligibleCount > 0
                      ? `${formatPercent(assessedCount, eligibleCount)} assessed`
                      : "—"}
                  </span>
                </div>

                {/* Labelled Recharts horizontal stacked coverage bar */}
                <div className="h-[28px] w-full" aria-hidden="true">
                  {eligibleCount > 0 ? (
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart
                        data={coverageChartData}
                        layout="vertical"
                        margin={{ top: 0, right: 0, bottom: 0, left: 0 }}
                        barSize={18}
                      >
                        <XAxis type="number" domain={[0, eligibleCount]} hide />
                        <YAxis type="category" dataKey="name" hide />
                        <Tooltip
                          cursor={false}
                          contentStyle={{
                            background: "var(--popover)",
                            border: "1px solid var(--border)",
                            borderRadius: 8,
                            color: "var(--foreground)",
                            fontSize: 12,
                          }}
                        />
                        <Bar
                          dataKey="assessed"
                          name="With recorded evidence"
                          stackId="a"
                          fill="var(--accent-teal)"
                          radius={
                            summary.insufficient_evidence > 0
                              ? [6, 0, 0, 6]
                              : [6, 6, 6, 6]
                          }
                          isAnimationActive={!reduced}
                        />
                        <Bar
                          dataKey="insufficient"
                          name="Insufficient evidence"
                          stackId="a"
                          fill="var(--muted-foreground)"
                          opacity={0.45}
                          radius={
                            assessedCount > 0 ? [0, 6, 6, 0] : [6, 6, 6, 6]
                          }
                          isAnimationActive={!reduced}
                        />
                      </BarChart>
                    </ResponsiveContainer>
                  ) : (
                    <div className="h-[18px] w-full rounded-md bg-muted" />
                  )}
                </div>

                <dl className="space-y-1.5 text-xs">
                  <div className="flex items-center justify-between gap-2">
                    <dt className="flex items-center gap-2 text-muted-foreground">
                      <span
                        className="size-2 shrink-0 rounded-full"
                        style={{ background: "var(--accent-teal)" }}
                      />
                      With recorded evidence
                    </dt>
                    <dd className="font-semibold tabular-nums text-foreground">
                      {assessedCount}
                    </dd>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <dt className="flex items-center gap-2 text-muted-foreground">
                      <span className="size-2 shrink-0 rounded-full bg-muted-foreground/60" />
                      Insufficient evidence
                    </dt>
                    <dd className="font-semibold tabular-nums text-foreground">
                      {summary.insufficient_evidence}
                    </dd>
                  </div>
                </dl>
              </div>

              <p className="border-t border-border/70 pt-2.5 text-[11px] leading-relaxed text-muted-foreground">
                Eligible assets not flagged as insufficient evidence. Does not
                indicate safety certification.
              </p>
            </div>
          ) : null}
        </Panel>

        {/* 4 cols: Discoverable OrbitBrief Advisory */}
        <div
          ref={orbitBriefContainerRef}
          className="flex min-w-0 flex-col gap-2.5 lg:col-span-4"
        >
          {allAssets.length > 0 ? (
            <div className="flex items-center gap-2">
              <label htmlFor="orbitbrief-asset-select" className="sr-only">
                Select asset for OrbitBrief
              </label>
              <Select
                value={selectedBriefAssetId}
                onValueChange={setSelectedBriefAssetId}
              >
                <SelectTrigger
                  id="orbitbrief-asset-select"
                  className="h-9 min-w-0 flex-1 bg-card text-xs"
                >
                  <SelectValue placeholder="Choose an asset…" />
                </SelectTrigger>
                <SelectContent>
                  {allAssets.map((a) => (
                    <SelectItem key={a.asset_id} value={a.asset_id}>
                      <span className="orbital-mono mr-1.5 text-[11px]">
                        {a.asset_code}
                      </span>
                      {a.asset_name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              {selectedBriefAsset ? (
                <RouterLink
                  to="/assets/$assetId"
                  params={{ assetId: selectedBriefAsset.asset_id }}
                  className="inline-flex h-9 shrink-0 items-center gap-1 rounded-md border border-border bg-card px-2.5 text-xs font-medium text-foreground hover:border-primary/50 hover:text-primary"
                >
                  Passport
                  <ExternalLink className="size-3" aria-hidden="true" />
                </RouterLink>
              ) : null}
            </div>
          ) : null}

          <OrbitBriefPanel
            orgId={orgId}
            assetId={selectedBriefAsset?.asset_id ?? ""}
            assetCode={selectedBriefAsset?.asset_code}
            assetName={selectedBriefAsset?.asset_name}
            readinessState={selectedBriefAsset?.state}
            blockerCount={selectedBriefAsset?.blockers.length}
            warningCount={selectedBriefAsset?.warnings.length}
            compact
            className="flex-1"
          />
        </div>
      </div>

      {/* Row 3: Prioritized Action Centre (5 cols, first on mobile) + Asset Readiness Breakdown (7 cols) */}
      <div className="grid min-w-0 gap-4 lg:grid-cols-12">
        {/* 5 cols: Intelligent Action Centre */}
        <section
          aria-label="Intelligent Action Centre"
          className="order-1 flex min-w-0 flex-col rounded-xl border border-border bg-card p-5 lg:col-span-5"
        >
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <h2
                className="text-base font-semibold tracking-[-0.01em] text-foreground"
                style={{ fontFamily: "var(--font-display)" }}
              >
                Intelligent Action Centre
              </h2>
              <p className="mt-0.5 text-xs text-muted-foreground">
                Each finding counts once per affected asset.
              </p>
            </div>
            {actionsQuery.data ? (
              <div className="flex items-center gap-1.5 text-[11px] font-semibold tabular-nums">
                <span className="rounded-full border border-critical-border bg-critical-bg px-2 py-0.5 text-critical">
                  {actionsQuery.data.blocker_count} blockers
                </span>
                <span className="rounded-full border border-attention-border bg-attention-bg px-2 py-0.5 text-attention">
                  {actionsQuery.data.warning_count} warnings
                </span>
              </div>
            ) : null}
          </div>

          {/* Action filters */}
          <div className="mt-3.5 space-y-2">
            <div className="relative min-w-0">
              <Search
                className="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground"
                aria-hidden="true"
              />
              <Input
                value={actionSearch}
                onChange={(e) => setActionSearch(e.target.value)}
                placeholder="Search asset code, name, or action…"
                aria-label="Search action queue"
                className="h-9 pl-8 text-xs"
              />
            </div>
            <div className="grid gap-2 sm:grid-cols-2">
              <Select
                value={actionSeverity}
                onValueChange={(v) =>
                  setActionSeverity(v as "all" | "blocker" | "warning")
                }
              >
                <SelectTrigger
                  aria-label="Filter by severity"
                  className="h-9 w-full text-xs"
                >
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All severities</SelectItem>
                  <SelectItem value="blocker">Blockers</SelectItem>
                  <SelectItem value="warning">Warnings</SelectItem>
                </SelectContent>
              </Select>
              {availableRecordTypes.length > 1 ? (
                <Select value={actionType} onValueChange={setActionType}>
                  <SelectTrigger
                    aria-label="Filter by record type"
                    className="h-9 w-full text-xs"
                  >
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All types</SelectItem>
                    {availableRecordTypes.map((type) => (
                      <SelectItem key={type} value={type}>
                        {formatRecordType(type)}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              ) : null}
            </div>
          </div>

          {/* Queue list */}
          <div className="mt-3.5 flex-1">
            {actionsQuery.isLoading ? (
              <LoadingPanelSkeleton rows={5} />
            ) : actionsQuery.isError ? (
              <ErrorState onRetry={() => void actionsQuery.refetch()} />
            ) : filteredActions.length === 0 ? (
              <EmptyState
                title={
                  allActions.length === 0
                    ? "No active blockers or warnings"
                    : "No matching actions"
                }
                description={
                  allActions.length === 0
                    ? "All assessed assets are clear of overdue maintenance, open work orders, and compliance gaps."
                    : "Try clearing the severity, type, or search filter."
                }
                className="border-dashed py-8"
              />
            ) : (
              <>
                <ul className="divide-y divide-border rounded-lg border border-border">
                  {visibleActions.map((item) => {
                    const rowId = `${item.asset_id}-${item.record_type}-${item.record_id}`
                    const isExpanded = expandedActionId === rowId
                    const isBlocker = item.severity === "blocker"
                    const dueLabel = formatDateOnly(item.due_date)

                    return (
                      <li key={rowId} className="min-w-0 p-3">
                        <div className="flex items-start gap-2.5">
                          <span
                            className={cn(
                              "mt-0.5 flex size-7 shrink-0 items-center justify-center rounded-md border",
                              isBlocker
                                ? "border-critical-border bg-critical-bg text-critical"
                                : "border-attention-border bg-attention-bg text-attention",
                            )}
                            title={isBlocker ? "Blocker" : "Warning"}
                          >
                            <FindingTypeIcon recordType={item.record_type} />
                          </span>

                          <div className="min-w-0 flex-1 space-y-1">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span
                                className={cn(
                                  "rounded px-1.5 py-0.5 text-[11px] font-semibold",
                                  isBlocker
                                    ? "bg-critical-bg text-critical"
                                    : "bg-attention-bg text-attention",
                                )}
                              >
                                {isBlocker ? "Blocker" : "Warning"}
                              </span>
                              <span className="orbital-mono whitespace-nowrap rounded border border-border bg-muted/60 px-1.5 py-0.5 text-[11px] text-foreground">
                                {item.asset_code}
                              </span>
                              {dueLabel ? (
                                <span className="text-[11px] tabular-nums text-muted-foreground">
                                  Due {dueLabel}
                                </span>
                              ) : null}
                            </div>

                            <p className="text-sm font-semibold leading-snug text-foreground">
                              {item.title}
                            </p>
                            <p className="text-xs text-muted-foreground">
                              {item.asset_name} ·{" "}
                              {formatRecordType(item.record_type)}
                            </p>

                            {isExpanded ? (
                              <div className="mt-2 space-y-1.5 rounded-md border border-border/70 bg-muted/30 p-2.5 text-xs">
                                <p className="leading-relaxed text-foreground">
                                  {item.detail}
                                </p>
                                <p className="text-muted-foreground">
                                  <strong className="text-foreground">
                                    Next step:
                                  </strong>{" "}
                                  {item.recommended_action}
                                </p>
                              </div>
                            ) : null}

                            <div className="flex flex-wrap items-center gap-2 pt-1">
                              <button
                                type="button"
                                onClick={() =>
                                  setExpandedActionId(isExpanded ? null : rowId)
                                }
                                aria-expanded={isExpanded}
                                className="inline-flex min-h-7 items-center gap-1 text-xs font-medium text-muted-foreground hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                              >
                                {isExpanded ? (
                                  <>
                                    Hide detail{" "}
                                    <ChevronUp className="size-3.5" />
                                  </>
                                ) : (
                                  <>
                                    Details <ChevronDown className="size-3.5" />
                                  </>
                                )}
                              </button>
                              <RouterLink
                                to={item.destination_route as "/"}
                                className="inline-flex min-h-7 items-center gap-1 text-xs font-semibold text-primary hover:underline"
                              >
                                Open target
                                <ExternalLink
                                  className="size-3"
                                  aria-hidden="true"
                                />
                              </RouterLink>
                            </div>
                          </div>
                        </div>
                      </li>
                    )
                  })}
                </ul>
                {filteredActions.length > 8 ? (
                  <div className="mt-3 flex justify-center">
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => setShowAllActions((v) => !v)}
                      className="text-xs"
                    >
                      {showAllActions
                        ? "Show top 8 actions"
                        : `Show all ${filteredActions.length} actions`}
                    </Button>
                  </div>
                ) : null}
              </>
            )}
          </div>
        </section>

        {/* 7 cols: Asset Readiness Breakdown */}
        <section
          aria-label="Asset Readiness Breakdown"
          className="order-2 flex min-w-0 flex-col rounded-xl border border-border bg-card p-5 lg:col-span-7"
        >
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <h2
                className="text-base font-semibold tracking-[-0.01em] text-foreground"
                style={{ fontFamily: "var(--font-display)" }}
              >
                Asset Readiness Breakdown
              </h2>
              <p className="mt-0.5 text-xs text-muted-foreground tabular-nums">
                Showing {filteredAssets.length} of {allAssets.length} assets
              </p>
            </div>
            {activeAssetFilterCount > 0 ? (
              <Button
                size="sm"
                variant="outline"
                onClick={() => {
                  setStateFilter("all")
                  setAssetSearch("")
                }}
                className="h-8 gap-1.5 text-xs"
              >
                <X className="size-3.5" aria-hidden="true" />
                Clear filter
              </Button>
            ) : null}
          </div>

          {/* Search + state filter bar */}
          <div className="mt-3.5 flex flex-col gap-2 sm:flex-row">
            <div className="relative min-w-0 flex-1">
              <Search
                className="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground"
                aria-hidden="true"
              />
              <Input
                value={assetSearch}
                onChange={(e) => setAssetSearch(e.target.value)}
                placeholder="Search by asset code, name, or explanation…"
                aria-label="Search assets"
                className="h-9 pl-8 text-xs"
              />
            </div>
            <Select value={stateFilter} onValueChange={setStateFilter}>
              <SelectTrigger
                aria-label="Filter by readiness state"
                className="h-9 w-full text-xs sm:w-[205px]"
              >
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All readiness states</SelectItem>
                <SelectItem value="not_ready">Not ready</SelectItem>
                <SelectItem value="attention_required">
                  Attention required
                </SelectItem>
                <SelectItem value="ready">Ready</SelectItem>
                <SelectItem value="insufficient_evidence">
                  Insufficient evidence
                </SelectItem>
                <SelectItem value="not_applicable">
                  Not applicable (retired)
                </SelectItem>
              </SelectContent>
            </Select>
          </div>

          {/* Active filter chip */}
          {stateFilter !== "all" ? (
            <div className="mt-2.5 flex flex-wrap items-center gap-2 text-xs">
              <span className="text-muted-foreground">Active filter:</span>
              <button
                type="button"
                onClick={() => setStateFilter("all")}
                className="inline-flex items-center gap-1.5 rounded-full border border-primary/35 bg-primary/10 px-2.5 py-0.5 text-xs font-medium text-primary hover:bg-primary/15"
              >
                {READINESS_META[stateFilter as ReadinessState]?.label ??
                  stateFilter}
                <X className="size-3" aria-hidden="true" />
              </button>
            </div>
          ) : null}

          <div className="mt-3.5 flex-1">
            {readinessQuery.isLoading ? (
              <LoadingPanelSkeleton rows={6} />
            ) : readinessQuery.isError ? (
              <ErrorState onRetry={() => void readinessQuery.refetch()} />
            ) : filteredAssets.length === 0 ? (
              <EmptyState
                icon={<Activity className="size-5" aria-hidden="true" />}
                title={
                  allAssets.length === 0
                    ? "No assets evaluated"
                    : "No matching assets"
                }
                description={
                  allAssets.length === 0
                    ? "Register assets and record operational evidence to evaluate readiness."
                    : "No assets match the selected readiness filter or search query."
                }
              />
            ) : (
              <ul className="divide-y divide-border rounded-lg border border-border">
                {filteredAssets.map((asset) => {
                  const meta = READINESS_META[asset.state]
                  const isExpanded = expandedAssetId === asset.asset_id
                  const isSelectedForBrief =
                    selectedBriefAssetId === asset.asset_id
                  const blockerCount = asset.blockers.length
                  const warningCount = asset.warnings.length

                  return (
                    <li
                      key={asset.asset_id}
                      className={cn(
                        "min-w-0 p-3.5 transition-colors",
                        isSelectedForBrief
                          ? "bg-primary/[0.03]"
                          : "hover:bg-accent/25",
                      )}
                    >
                      <div className="flex flex-col gap-2.5">
                        {/* Top row: code + name + status badge */}
                        <div className="flex flex-wrap items-start justify-between gap-2">
                          <div className="flex min-w-0 flex-1 flex-wrap items-center gap-2">
                            <span className="orbital-mono whitespace-nowrap shrink-0 rounded border border-border bg-muted/60 px-2 py-0.5 text-[11px] font-medium text-foreground">
                              {asset.asset_code}
                            </span>
                            <RouterLink
                              to="/assets/$assetId"
                              params={{ assetId: asset.asset_id }}
                              className="min-w-0 text-sm font-semibold text-foreground hover:text-primary"
                            >
                              {asset.asset_name}
                            </RouterLink>
                          </div>
                          <StatusBadge
                            status={meta.status}
                            label={meta.label}
                          />
                        </div>

                        {/* Explanation */}
                        <p className="text-xs leading-relaxed text-muted-foreground">
                          {asset.explanation}
                        </p>

                        {/* Meta chips + row actions */}
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex flex-wrap items-center gap-1.5 text-[11px] tabular-nums">
                            {blockerCount > 0 ? (
                              <span className="rounded-full border border-critical-border bg-critical-bg px-2 py-0.5 font-semibold text-critical">
                                {blockerCount}{" "}
                                {blockerCount === 1 ? "blocker" : "blockers"}
                              </span>
                            ) : null}
                            {warningCount > 0 ? (
                              <span className="rounded-full border border-attention-border bg-attention-bg px-2 py-0.5 font-semibold text-attention">
                                {warningCount}{" "}
                                {warningCount === 1 ? "warning" : "warnings"}
                              </span>
                            ) : null}
                            <span className="rounded border border-border bg-muted/40 px-1.5 py-0.5 capitalize text-muted-foreground">
                              {asset.criticality} criticality
                            </span>
                            <span className="rounded border border-border bg-muted/40 px-1.5 py-0.5 capitalize text-muted-foreground">
                              {asset.lifecycle_status.replace(/_/g, " ")}
                            </span>
                          </div>

                          <div className="flex flex-wrap items-center gap-2">
                            <button
                              type="button"
                              aria-expanded={isExpanded}
                              onClick={() =>
                                setExpandedAssetId(
                                  isExpanded ? null : asset.asset_id,
                                )
                              }
                              className="inline-flex min-h-8 items-center gap-1 rounded-md px-2 text-xs font-medium text-muted-foreground hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                            >
                              {isExpanded ? (
                                <>
                                  Hide evidence{" "}
                                  <ChevronUp className="size-3.5" />
                                </>
                              ) : (
                                <>
                                  Evidence <ChevronDown className="size-3.5" />
                                </>
                              )}
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                handleSelectForOrbitBrief(asset.asset_id)
                              }
                              className={cn(
                                "inline-flex min-h-8 items-center gap-1 rounded-md border px-2.5 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                                isSelectedForBrief
                                  ? "border-primary/45 bg-primary/10 text-primary"
                                  : "border-border text-muted-foreground hover:border-primary/45 hover:text-primary",
                              )}
                            >
                              <Sparkles className="size-3" aria-hidden="true" />
                              OrbitBrief
                            </button>
                            <OrbitGraph compact assetId={asset.asset_id} />
                            <RouterLink
                              to="/assets/$assetId"
                              params={{ assetId: asset.asset_id }}
                              className="inline-flex min-h-8 items-center gap-1 rounded-md border border-border px-2.5 text-xs font-medium text-foreground hover:border-primary/45 hover:text-primary"
                            >
                              Passport
                              <ExternalLink
                                className="size-3"
                                aria-hidden="true"
                              />
                            </RouterLink>
                          </div>
                        </div>

                        {/* Expandable deterministic evidence drawer */}
                        {isExpanded ? (
                          <div className="space-y-3 rounded-lg border border-border/80 bg-muted/25 p-3 text-xs">
                            {asset.blockers.length > 0 ? (
                              <div>
                                <h3 className="font-semibold text-critical">
                                  Blockers ({asset.blockers.length})
                                </h3>
                                <ul className="mt-1.5 space-y-1.5">
                                  {asset.blockers.map((f) => (
                                    <li
                                      key={`${f.record_type}:${f.record_id}`}
                                      className="rounded border border-critical-border/60 bg-card p-2"
                                    >
                                      <p className="font-medium text-foreground">
                                        {f.title}
                                      </p>
                                      <p className="mt-0.5 text-muted-foreground">
                                        {f.detail}
                                      </p>
                                    </li>
                                  ))}
                                </ul>
                              </div>
                            ) : null}

                            {asset.warnings.length > 0 ? (
                              <div>
                                <h3 className="font-semibold text-attention">
                                  Warnings ({asset.warnings.length})
                                </h3>
                                <ul className="mt-1.5 space-y-1.5">
                                  {asset.warnings.map((f) => (
                                    <li
                                      key={`${f.record_type}:${f.record_id}`}
                                      className="rounded border border-attention-border/60 bg-card p-2"
                                    >
                                      <p className="font-medium text-foreground">
                                        {f.title}
                                      </p>
                                      <p className="mt-0.5 text-muted-foreground">
                                        {f.detail}
                                      </p>
                                    </li>
                                  ))}
                                </ul>
                              </div>
                            ) : null}

                            <div>
                              <h3 className="font-semibold text-foreground">
                                Supporting evidence
                              </h3>
                              {asset.supporting_evidence.length > 0 ? (
                                <ul className="mt-1 list-disc space-y-0.5 pl-4 text-muted-foreground">
                                  {asset.supporting_evidence.map((ev) => (
                                    <li key={ev}>{ev}</li>
                                  ))}
                                </ul>
                              ) : (
                                <p className="mt-1 text-muted-foreground">
                                  No supporting evidence records returned.
                                </p>
                              )}
                            </div>
                          </div>
                        ) : null}
                      </div>
                    </li>
                  )
                })}
              </ul>
            )}
          </div>
        </section>
      </div>
    </motion.div>
  )
}
