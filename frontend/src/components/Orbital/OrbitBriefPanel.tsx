import { useMutation } from "@tanstack/react-query"
import { Link as RouterLink } from "@tanstack/react-router"
import {
  AlertCircle,
  CalendarClock,
  ChevronDown,
  ChevronUp,
  ExternalLink,
  FileCheck2,
  Loader2,
  RefreshCw,
  ShieldAlert,
  Sparkles,
  Wrench,
} from "lucide-react"
import { type ReactNode, useEffect, useRef, useState } from "react"

import {
  type OrbitBriefEvidenceRef,
  type OrbitBriefPublic,
  type ReadinessState,
  ReportingService,
} from "@/client"
import {
  type SemanticStatus,
  StatusBadge,
} from "@/components/Common/StatusBadge"
import { Button } from "@/components/ui/button"
import { cn } from "@/lib/utils"

/**
 * Session-only, in-memory cache keyed by orgId:assetId.
 * Never persisted to localStorage/sessionStorage per AI-01 / AI-04.
 */
const sessionBriefCache = new Map<string, OrbitBriefPublic>()

const READINESS_STATUS: Record<
  ReadinessState,
  { status: SemanticStatus; label: string }
> = {
  ready: { status: "ready", label: "Ready" },
  attention_required: { status: "attention", label: "Attention required" },
  not_ready: { status: "critical", label: "Not ready" },
  insufficient_evidence: { status: "info", label: "Insufficient evidence" },
  not_applicable: { status: "neutral", label: "Not applicable" },
}

function getEvidenceRoute(
  ref: OrbitBriefEvidenceRef,
  assetId: string,
): string | null {
  switch (ref.record_type) {
    case "work_order":
    case "preventive_schedule":
    case "inspection":
    case "maintenance_record":
      return "/maintenance"
    case "compliance_requirement":
    case "document":
      return "/compliance"
    case "transfer":
      return "/transfers"
    case "asset":
      return `/assets/${assetId}`
    default:
      return null
  }
}

function EvidenceIcon({ recordType }: { recordType: string }) {
  switch (recordType) {
    case "work_order":
    case "preventive_schedule":
    case "inspection":
    case "maintenance_record":
      return <Wrench className="size-3.5 shrink-0 text-accent-teal" />
    case "compliance_requirement":
    case "document":
      return <FileCheck2 className="size-3.5 shrink-0 text-accent-teal" />
    case "transfer":
      return <CalendarClock className="size-3.5 shrink-0 text-accent-teal" />
    default:
      return <ShieldAlert className="size-3.5 shrink-0 text-accent-teal" />
  }
}

function formatModeBadge(brief: OrbitBriefPublic): {
  label: string
  tone: string
} {
  if (brief.mode === "gemini") {
    return {
      label: brief.model
        ? `Gemini advisory (${brief.model})`
        : "Gemini advisory",
      tone: "border-primary/40 bg-primary/12 text-primary",
    }
  }
  if (brief.mode === "rule_based") {
    return {
      label: "Rule-based advisory",
      tone: "border-border bg-muted text-muted-foreground",
    }
  }
  return {
    label: `Advisory (${brief.mode})`,
    tone: "border-border bg-muted text-muted-foreground",
  }
}

export interface OrbitBriefPanelProps {
  orgId: string
  assetId: string
  assetCode?: string
  assetName?: string
  readinessState?: ReadinessState
  blockerCount?: number
  warningCount?: number
  headerAction?: ReactNode
  compact?: boolean
  className?: string
}

/**
 * Shared, explicit-action OrbitBrief advisory panel.
 * Reuses the authorized ReportingService.createAssetOrbitBrief endpoint
 * without auto-invoking the provider on navigation or asset selection.
 */
export function OrbitBriefPanel({
  orgId,
  assetId,
  assetCode,
  assetName,
  readinessState,
  blockerCount,
  warningCount,
  headerAction,
  compact = false,
  className,
}: OrbitBriefPanelProps) {
  const cacheKey = `${orgId}:${assetId}`
  const activeKeyRef = useRef(cacheKey)
  activeKeyRef.current = cacheKey

  const [brief, setBrief] = useState<OrbitBriefPublic | null>(() =>
    orgId && assetId ? (sessionBriefCache.get(cacheKey) ?? null) : null,
  )
  const [errorMsg, setErrorMsg] = useState<string | null>(null)
  const [expanded, setExpanded] = useState(false)
  const [elapsedMs, setElapsedMs] = useState<number | null>(null)

  // Synchronize displayed advisory when org or asset changes; never leak across tenants/assets.
  useEffect(() => {
    setErrorMsg(null)
    setExpanded(false)
    setElapsedMs(null)
    setBrief(
      orgId && assetId ? (sessionBriefCache.get(cacheKey) ?? null) : null,
    )
  }, [cacheKey, orgId, assetId])

  const briefMutation = useMutation({
    mutationFn: async (requestContext: {
      key: string
      orgId: string
      assetId: string
    }) => {
      const started = performance.now()
      const res = await ReportingService.createAssetOrbitBrief({
        path: {
          org_id: requestContext.orgId,
          asset_id: requestContext.assetId,
        },
      })
      return {
        data: res.data,
        elapsed: Math.round(performance.now() - started),
        requestContext,
      }
    },
    onSuccess: ({ data, elapsed, requestContext }) => {
      // Ignore late responses after switching asset or organization, or mismatched IDs.
      if (data.asset_id !== requestContext.assetId) return
      sessionBriefCache.set(requestContext.key, data)
      if (activeKeyRef.current !== requestContext.key) return
      setBrief(data)
      setElapsedMs(elapsed)
      setErrorMsg(null)
      setExpanded(false)
    },
    onError: (_err, requestContext) => {
      if (activeKeyRef.current !== requestContext.key) return
      setErrorMsg("Unable to generate an advisory. Try again.")
    },
  })

  const isPendingForCurrent =
    briefMutation.isPending && briefMutation.variables?.key === cacheKey

  const handleGenerate = () => {
    if (!orgId || !assetId || isPendingForCurrent) return
    setErrorMsg(null)
    briefMutation.mutate({ key: cacheKey, orgId, assetId })
  }

  const modeBadge = brief ? formatModeBadge(brief) : null
  const isLongSummary = (brief?.summary?.length ?? 0) > (compact ? 220 : 380)
  const displayedSummary =
    brief && isLongSummary && !expanded
      ? `${brief.summary.slice(0, compact ? 220 : 380).trimEnd()}…`
      : brief?.summary

  const statusMeta = readinessState ? READINESS_STATUS[readinessState] : null

  return (
    <section
      aria-label="OrbitBrief advisory"
      className={cn(
        "flex flex-col rounded-xl border border-border bg-card text-card-foreground shadow-sm dark:border-primary/25 dark:bg-[#172B43]/70",
        className,
      )}
    >
      {/* Header */}
      <div
        className={cn(
          "flex gap-3 border-b border-border/80 px-4 py-3.5",
          compact ? "flex-col" : "flex-wrap items-start justify-between",
        )}
      >
        <div className="min-w-0 flex-1 space-y-1">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <span className="flex size-6 shrink-0 items-center justify-center rounded-md border border-primary/30 bg-primary/10 text-primary">
                <Sparkles className="size-3.5" aria-hidden="true" />
              </span>
              <h2
                className="text-sm font-semibold tracking-[-0.01em] text-foreground"
                style={{ fontFamily: "var(--font-display)" }}
              >
                OrbitBrief
              </h2>
            </div>
            {compact ? headerAction : null}
          </div>
          {assetCode || assetName ? (
            <p className="text-xs leading-snug text-muted-foreground">
              Advisory for{" "}
              {assetCode ? (
                <span className="orbital-mono whitespace-nowrap text-foreground">
                  {assetCode}
                </span>
              ) : null}
              {assetCode && assetName ? " · " : null}
              {assetName}
            </p>
          ) : (
            <p className="text-xs text-muted-foreground">
              Evidence-based explanation of recorded readiness and cost records.
            </p>
          )}
        </div>
        <div className="flex shrink-0 items-center gap-2">
          {!compact ? headerAction : null}
          <Button
            size="sm"
            variant={brief ? "outline" : "default"}
            onClick={handleGenerate}
            disabled={!orgId || !assetId || isPendingForCurrent}
            className={cn(
              "min-h-9 gap-1.5 text-xs font-semibold",
              compact && "w-full",
            )}
          >
            {isPendingForCurrent ? (
              <>
                <Loader2 className="size-3.5 animate-spin" aria-hidden="true" />
                Analyzing…
              </>
            ) : brief ? (
              <>
                <RefreshCw className="size-3.5" aria-hidden="true" />
                Refresh advisory
              </>
            ) : (
              <>
                <Sparkles className="size-3.5" aria-hidden="true" />
                Generate OrbitBrief
              </>
            )}
          </Button>
        </div>
      </div>

      {/* Deterministic Snapshot Strip */}
      {statusMeta ||
      blockerCount !== undefined ||
      warningCount !== undefined ? (
        <div className="flex flex-wrap items-center gap-2 border-b border-border/60 bg-muted/35 px-4 py-2 text-xs">
          {statusMeta ? (
            <StatusBadge status={statusMeta.status} label={statusMeta.label} />
          ) : null}
          {blockerCount !== undefined ? (
            <span className="tabular-nums text-muted-foreground">
              <strong className="text-foreground">{blockerCount}</strong>{" "}
              {blockerCount === 1 ? "blocker" : "blockers"}
            </span>
          ) : null}
          {warningCount !== undefined ? (
            <span className="tabular-nums text-muted-foreground">
              <strong className="text-foreground">{warningCount}</strong>{" "}
              {warningCount === 1 ? "warning" : "warnings"}
            </span>
          ) : null}
        </div>
      ) : null}

      {/* Body */}
      <div className="flex flex-1 flex-col gap-3 p-4">
        {isPendingForCurrent ? (
          <div
            role="status"
            aria-live="polite"
            className="flex items-start gap-2.5 rounded-lg border border-primary/25 bg-primary/5 p-3 text-xs text-muted-foreground"
          >
            <Loader2
              className="mt-0.5 size-4 shrink-0 animate-spin text-primary"
              aria-hidden="true"
            />
            <div className="space-y-0.5">
              <p className="font-medium text-foreground">
                Analyzing recorded evidence…
              </p>
              <p>
                This optional advisory call may take several seconds. You can
                continue browsing while it completes.
              </p>
            </div>
          </div>
        ) : null}

        {errorMsg ? (
          <div
            role="alert"
            className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-critical-border bg-critical-bg p-3 text-xs text-critical"
          >
            <div className="flex items-start gap-2">
              <AlertCircle
                className="mt-0.5 size-4 shrink-0"
                aria-hidden="true"
              />
              <span>{errorMsg}</span>
            </div>
            <Button
              size="sm"
              variant="outline"
              onClick={handleGenerate}
              className="h-8 text-xs"
            >
              Try again
            </Button>
          </div>
        ) : null}

        {!brief && !isPendingForCurrent && !errorMsg ? (
          <div className="flex flex-1 flex-col justify-center rounded-lg border border-dashed border-border bg-muted/20 px-4 py-5 text-center">
            <p className="text-xs leading-relaxed text-muted-foreground">
              Generate an advisory from recorded readiness and cost evidence.
            </p>
            <p className="mt-1.5 text-[11px] text-muted-foreground/85">
              Runs only when requested. Advisory text never modifies asset
              readiness status.
            </p>
          </div>
        ) : null}

        {brief ? (
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span
                className={cn(
                  "inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-semibold",
                  modeBadge?.tone,
                )}
              >
                {errorMsg ? "Prior · " : ""}
                {modeBadge?.label}
              </span>
              <span className="text-[11px] tabular-nums text-muted-foreground">
                {new Date(brief.generated_at).toLocaleString()}
                {elapsedMs !== null
                  ? ` · ${(elapsedMs / 1000).toFixed(1)}s`
                  : ""}
              </span>
            </div>

            <div className="space-y-1.5">
              <p className="text-[13.5px] leading-[1.6] text-foreground">
                {displayedSummary}
              </p>
              {isLongSummary ? (
                <button
                  type="button"
                  onClick={() => setExpanded((v) => !v)}
                  className="inline-flex items-center gap-1 text-xs font-semibold text-primary hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  {expanded ? (
                    <>
                      Show less <ChevronUp className="size-3.5" />
                    </>
                  ) : (
                    <>
                      Read full advisory <ChevronDown className="size-3.5" />
                    </>
                  )}
                </button>
              ) : null}
            </div>

            <div className="border-t border-border/70 pt-2.5">
              <h3 className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
                Evidence references
              </h3>
              {brief.evidence_refs.length === 0 ? (
                <p className="mt-1.5 text-xs text-muted-foreground">
                  No evidence references returned.
                </p>
              ) : (
                <ul className="mt-1.5 space-y-1.5">
                  {brief.evidence_refs.map((ref) => {
                    const route = getEvidenceRoute(ref, assetId)
                    return (
                      <li
                        key={`${ref.record_type}:${ref.record_id}`}
                        className="flex items-center justify-between gap-2 rounded-md border border-border/60 bg-muted/25 px-2.5 py-1.5 text-xs"
                      >
                        <span className="flex min-w-0 items-center gap-2">
                          <EvidenceIcon recordType={ref.record_type} />
                          <span className="truncate text-foreground">
                            {ref.label}
                          </span>
                        </span>
                        {route ? (
                          <RouterLink
                            to={route as "/"}
                            className="inline-flex shrink-0 items-center gap-1 font-medium text-accent-teal hover:underline"
                          >
                            Open
                            <ExternalLink className="size-3" />
                          </RouterLink>
                        ) : (
                          <span className="orbital-mono shrink-0 text-[11px] text-muted-foreground">
                            {ref.record_id.slice(0, 8)}
                          </span>
                        )}
                      </li>
                    )
                  })}
                </ul>
              )}
            </div>

            <p className="border-t border-border/60 pt-2 text-[11px] leading-relaxed text-muted-foreground">
              {brief.disclaimer}
            </p>
          </div>
        ) : null}
      </div>
    </section>
  )
}
