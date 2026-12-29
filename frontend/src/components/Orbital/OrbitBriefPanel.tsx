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
import { motion, useReducedMotion } from "motion/react"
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
import { extractErrorMessage } from "@/utils"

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

/**
 * Compact liquid-titanium orbital AI companion ("Orbi") for OrbitBrief.
 * Signals the optional assistant layer unmistakably while matching the
 * Midnight Navy × Luminous Titanium Teal visual identity.
 */
function OrbiCompanion({
  state,
  reduced,
}: {
  state: "idle" | "thinking" | "ready" | "error"
  reduced: boolean
}) {
  const eyeColor =
    state === "error" ? "#F87171" : state === "thinking" ? "#59BDB5" : "#32D5C1"

  return (
    <motion.div
      aria-hidden="true"
      className="relative flex size-11 shrink-0 items-center justify-center"
      animate={
        reduced
          ? undefined
          : state === "thinking"
            ? { y: [0, -3.5, 0], rotate: [-4, 4, -4] }
            : { y: [0, -2.5, 0] }
      }
      transition={{
        duration: state === "thinking" ? 1.4 : 3.6,
        repeat: Number.POSITIVE_INFINITY,
        ease: "easeInOut",
      }}
    >
      <svg
        viewBox="0 0 48 48"
        className="size-11 overflow-visible"
        role="img"
        aria-label="Orbi AI assistant"
      >
        <defs>
          <radialGradient id="orbiBody" cx="36%" cy="30%" r="70%">
            <stop offset="0%" stopColor="#F5FAFC" />
            <stop offset="32%" stopColor="#B9C7D1" />
            <stop offset="72%" stopColor="#29494F" />
            <stop offset="100%" stopColor="#0B1424" />
          </radialGradient>
          <linearGradient id="orbiRing" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#59BDB5" />
            <stop offset="50%" stopColor="#E6EEF2" />
            <stop offset="100%" stopColor="#20C7B5" />
          </linearGradient>
        </defs>

        {/* Subtle tilting orbital halo */}
        <ellipse
          cx="24"
          cy="25"
          rx="21"
          ry="7.5"
          fill="none"
          stroke="url(#orbiRing)"
          strokeWidth="2"
          opacity={state === "thinking" ? 0.95 : 0.7}
          transform="rotate(-18 24 25)"
        />
        {/* Antenna tip */}
        <line
          x1="24"
          y1="8"
          x2="24"
          y2="13"
          stroke="#B9C7D1"
          strokeWidth="2"
          strokeLinecap="round"
        />
        <circle cx="24" cy="6.5" r="2.3" fill={eyeColor} />

        {/* Spherical titanium head */}
        <circle
          cx="24"
          cy="24"
          r="12.5"
          fill="url(#orbiBody)"
          stroke="rgba(230,238,242,0.55)"
          strokeWidth="1"
        />
        {/* Dark glass visor */}
        <rect
          x="15"
          y="19.5"
          width="18"
          height="9.5"
          rx="4.75"
          fill="#0B1424"
          stroke="rgba(89,189,181,0.45)"
          strokeWidth="0.9"
        />
        {/* Expressive glowing eyes */}
        <circle cx="20.2" cy="24.2" r="2.1" fill={eyeColor} />
        <circle cx="27.8" cy="24.2" r="2.1" fill={eyeColor} />
        <circle cx="19.6" cy="23.5" r="0.65" fill="#FFFFFF" />
        <circle cx="27.2" cy="23.5" r="0.65" fill="#FFFFFF" />
      </svg>
    </motion.div>
  )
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

function getEvidenceStyle(label: string): {
  chip: string
  border: string
  iconClass: string
  tag: string | null
} {
  if (/^blocker/i.test(label)) {
    return {
      chip: "bg-critical-bg text-critical",
      border: "border-critical-border/70 bg-critical-bg/35",
      iconClass: "text-critical",
      tag: "Blocker",
    }
  }
  if (/^warning/i.test(label)) {
    return {
      chip: "bg-attention-bg text-attention",
      border: "border-attention-border/70 bg-attention-bg/35",
      iconClass: "text-attention",
      tag: "Warning",
    }
  }
  return {
    chip: "bg-[#20C7B5]/15 text-[#124B50] dark:text-[#59BDB5]",
    border: "border-border/70 bg-muted/30",
    iconClass: "text-accent-teal",
    tag: null,
  }
}

function EvidenceIcon({
  recordType,
  className,
}: {
  recordType: string
  className?: string
}) {
  switch (recordType) {
    case "work_order":
    case "preventive_schedule":
    case "inspection":
    case "maintenance_record":
      return <Wrench className={cn("size-3.5 shrink-0", className)} />
    case "compliance_requirement":
    case "document":
      return <FileCheck2 className={cn("size-3.5 shrink-0", className)} />
    case "transfer":
      return <CalendarClock className={cn("size-3.5 shrink-0", className)} />
    default:
      return <ShieldAlert className={cn("size-3.5 shrink-0", className)} />
  }
}

function formatModeBadge(brief: OrbitBriefPublic): {
  label: string
  tone: string
} {
  if (brief.mode === "gemini") {
    return {
      label: brief.model ? `Gemini · ${brief.model}` : "Gemini advisory",
      tone: "border-[#20C7B5]/45 bg-[#20C7B5]/15 text-[#124B50] dark:text-[#59BDB5]",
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

function truncateCleanly(text: string, maxLen: number): string {
  if (text.length <= maxLen) return text
  const cut = text.slice(0, maxLen)
  const lastSpace = cut.lastIndexOf(" ")
  return `${(lastSpace > 80 ? cut.slice(0, lastSpace) : cut).trimEnd()}…`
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
 * Shared, explicit-action OrbitBrief advisory panel featuring Orbi,
 * the compact orbital AI assistant companion.
 * Reuses ReportingService.createAssetOrbitBrief without auto-invoking.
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
  const reduced = Boolean(useReducedMotion())
  const cacheKey = `${orgId}:${assetId}:${readinessState}:${blockerCount}:${warningCount}`
  const activeKeyRef = useRef(cacheKey)
  activeKeyRef.current = cacheKey

  const [brief, setBrief] = useState<OrbitBriefPublic | null>(() =>
    orgId && assetId ? (sessionBriefCache.get(cacheKey) ?? null) : null,
  )
  const [errorMsg, setErrorMsg] = useState<string | null>(null)
  const [expanded, setExpanded] = useState(false)
  const [elapsedMs, setElapsedMs] = useState<number | null>(null)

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
      if (data.asset_id !== requestContext.assetId) return
      sessionBriefCache.set(requestContext.key, data)
      if (activeKeyRef.current !== requestContext.key) return
      setBrief(data)
      setElapsedMs(elapsed)
      setErrorMsg(null)
      setExpanded(false)
    },
    onError: (err, requestContext) => {
      if (activeKeyRef.current !== requestContext.key) return
      setErrorMsg(extractErrorMessage(err))
    },
  })

  const isPendingForCurrent =
    briefMutation.isPending && briefMutation.variables?.key === cacheKey

  const handleGenerate = () => {
    if (!orgId || !assetId || isPendingForCurrent) return
    setErrorMsg(null)
    briefMutation.mutate({ key: cacheKey, orgId, assetId })
  }

  const companionState = isPendingForCurrent
    ? "thinking"
    : errorMsg
      ? "error"
      : brief
        ? "ready"
        : "idle"

  const modeBadge = brief ? formatModeBadge(brief) : null
  const maxPreviewChars = compact ? 320 : 480
  const isLongSummary = (brief?.summary?.length ?? 0) > maxPreviewChars
  const displayedSummary =
    brief && isLongSummary && !expanded
      ? truncateCleanly(brief.summary, maxPreviewChars)
      : brief?.summary

  const statusMeta = readinessState ? READINESS_STATUS[readinessState] : null

  return (
    <section
      aria-label="OrbitBrief advisory"
      data-orbitbrief-panel="true"
      className={cn(
        "ao-titanium-edge flex flex-col rounded-xl border border-[#20C7B5]/35 bg-card text-card-foreground shadow-sm dark:bg-[linear-gradient(160deg,rgba(18,75,80,0.42)_0%,rgba(16,30,47,0.96)_48%,rgba(11,20,36,0.98)_100%)]",
        className,
      )}
    >
      {/* Header with Orbi companion */}
      <div
        className={cn(
          "flex gap-3 border-b border-border/75 px-4 py-3.5",
          compact ? "flex-col" : "flex-wrap items-center justify-between",
        )}
      >
        <div className="flex min-w-0 flex-1 items-center gap-3">
          <OrbiCompanion state={companionState} reduced={reduced} />
          <div className="min-w-0 flex-1 space-y-0.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-1.5">
                <h2
                  className="text-sm font-bold tracking-[-0.015em] text-foreground"
                  style={{ fontFamily: "var(--font-display)" }}
                >
                  OrbitBrief
                </h2>
                <span className="rounded-full border border-[#20C7B5]/40 bg-[#20C7B5]/12 px-2 py-0.5 text-[10.5px] font-semibold text-[#124B50] dark:text-[#59BDB5]">
                  Evidence advisory
                </span>
              </div>
              {compact ? headerAction : null}
            </div>
            <p className="truncate text-xs text-muted-foreground">
              {assetCode ? (
                <>
                  Assistant for{" "}
                  <span className="orbital-mono whitespace-nowrap font-medium text-foreground">
                    {assetCode}
                  </span>
                  {assetName ? ` · ${assetName}` : null}
                </>
              ) : (
                (assetName ?? "Your evidence-backed asset assistant")
              )}
            </p>
          </div>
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
                Analyzing evidence…
              </>
            ) : brief ? (
              <>
                <RefreshCw className="size-3.5" aria-hidden="true" />
                Refresh advisory
              </>
            ) : (
              <>
                <Sparkles className="size-3.5" aria-hidden="true" />
                Ask OrbitBrief
              </>
            )}
          </Button>
        </div>
      </div>

      {/* Instant visual status strip */}
      {statusMeta ||
      blockerCount !== undefined ||
      warningCount !== undefined ? (
        <div className="flex flex-wrap items-center gap-2 border-b border-border/60 bg-muted/35 px-4 py-2 text-xs">
          {statusMeta ? (
            <StatusBadge status={statusMeta.status} label={statusMeta.label} />
          ) : null}
          {blockerCount !== undefined ? (
            <span className="inline-flex items-center gap-1 rounded-full border border-critical-border/60 bg-critical-bg/50 px-2 py-0.5 text-[11px] font-semibold tabular-nums text-critical">
              {blockerCount} {blockerCount === 1 ? "blocker" : "blockers"}
            </span>
          ) : null}
          {warningCount !== undefined ? (
            <span className="inline-flex items-center gap-1 rounded-full border border-attention-border/60 bg-attention-bg/50 px-2 py-0.5 text-[11px] font-semibold tabular-nums text-attention">
              {warningCount} {warningCount === 1 ? "warning" : "warnings"}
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
            className="flex items-start gap-2.5 rounded-xl border border-[#20C7B5]/35 bg-[#20C7B5]/10 p-3 text-xs text-muted-foreground"
          >
            <Loader2
              className="mt-0.5 size-4 shrink-0 animate-spin text-[#20C7B5]"
              aria-hidden="true"
            />
            <div className="space-y-0.5">
              <p className="font-semibold text-foreground">
                Reading recorded evidence…
              </p>
              <p>Preparing the recorded evidence summary.</p>
            </div>
          </div>
        ) : null}

        {errorMsg ? (
          <div
            role="alert"
            className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-critical-border bg-critical-bg p-3 text-xs text-critical"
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
          <div className="flex flex-1 flex-col justify-center rounded-xl border border-dashed border-[#20C7B5]/35 bg-[#20C7B5]/[0.05] px-4 py-5 text-center">
            <p className="text-xs font-medium text-foreground">
              Need a fast summary of this asset?
            </p>
            <p className="mt-1 text-[11px] leading-relaxed text-muted-foreground">
              Click <strong>Ask OrbitBrief</strong> to turn blockers, schedules,
              and costs into a clear brief. Runs only on click.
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
                {new Date(brief.generated_at).toLocaleTimeString([], {
                  hour: "2-digit",
                  minute: "2-digit",
                })}
                {elapsedMs !== null
                  ? ` · ${(elapsedMs / 1000).toFixed(1)}s`
                  : ""}
              </span>
            </div>

            {/* Scannable assistant message bubble */}
            <div className="rounded-xl border border-border/80 bg-muted/35 px-3.5 py-3 dark:bg-[#0B1424]/55">
              <p className="text-[13px] leading-[1.55] text-foreground">
                {displayedSummary}
              </p>
              {isLongSummary ? (
                <button
                  type="button"
                  onClick={() => setExpanded((v) => !v)}
                  className="mt-1.5 inline-flex items-center gap-1 text-xs font-semibold text-accent-teal hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  {expanded ? (
                    <>
                      Show less <ChevronUp className="size-3.5" />
                    </>
                  ) : (
                    <>
                      Read full brief <ChevronDown className="size-3.5" />
                    </>
                  )}
                </button>
              ) : null}
            </div>

            {/* Color-coded evidence action cards */}
            <div className="space-y-1.5">
              <h3 className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
                Jump to evidence
              </h3>
              {brief.evidence_refs.length === 0 ? (
                <p className="text-xs text-muted-foreground">
                  No evidence references returned.
                </p>
              ) : (
                <ul className="space-y-1.5">
                  {brief.evidence_refs.map((ref) => {
                    const route = getEvidenceRoute(ref, assetId)
                    const style = getEvidenceStyle(ref.label)
                    const cleanLabel = style.tag
                      ? ref.label.replace(/^(blocker|warning)\s*:\s*/i, "")
                      : ref.label
                    return (
                      <li
                        key={`${ref.record_type}:${ref.record_id}`}
                        className={cn(
                          "flex items-center justify-between gap-2 rounded-lg border px-2.5 py-2 text-xs",
                          style.border,
                        )}
                      >
                        <span className="flex min-w-0 items-center gap-2">
                          <EvidenceIcon
                            recordType={ref.record_type}
                            className={style.iconClass}
                          />
                          {style.tag ? (
                            <span
                              className={cn(
                                "shrink-0 rounded px-1.5 py-0.5 text-[10px] font-semibold",
                                style.chip,
                              )}
                            >
                              {style.tag}
                            </span>
                          ) : null}
                          <span className="truncate font-medium text-foreground">
                            {cleanLabel}
                          </span>
                        </span>
                        {route ? (
                          <RouterLink
                            to={route as "/"}
                            className="inline-flex shrink-0 items-center gap-1 rounded-md bg-background/80 px-2 py-0.5 font-semibold text-foreground hover:text-primary"
                          >
                            Open
                            <ExternalLink className="size-3" />
                          </RouterLink>
                        ) : null}
                      </li>
                    )
                  })}
                </ul>
              )}
            </div>

            <p className="text-[11px] leading-snug text-muted-foreground">
              {brief.disclaimer}
            </p>
          </div>
        ) : null}
      </div>
    </section>
  )
}
