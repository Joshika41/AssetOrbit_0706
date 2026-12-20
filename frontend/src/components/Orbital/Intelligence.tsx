import type { LucideIcon } from "lucide-react"
import { Activity, ArrowRight, Boxes, Cpu, Package } from "lucide-react"
import { useReducedMotion } from "motion/react"
import type { ReactNode } from "react"
import { useEffect, useState } from "react"
import { Cell, Pie, PieChart, ResponsiveContainer, Tooltip } from "recharts"
import {
  type AssetSummaryPublic,
  ComplianceService,
  type ReadinessSummaryPublic,
} from "@/client"
import { cn } from "@/lib/utils"

export type Tone = "indigo" | "ready" | "attention" | "critical" | "neutral"
const color: Record<Tone, string> = {
  indigo: "var(--chart-1)",
  ready: "var(--ready)",
  attention: "var(--attention)",
  critical: "var(--critical)",
  neutral: "var(--muted-foreground)",
}
export type Segment = { label: string; value: number; tone: Tone }

export function Metric({
  label,
  value,
  detail,
  icon: Icon = Activity,
  tone = "indigo",
}: {
  label: string
  value: ReactNode
  detail?: ReactNode
  icon?: LucideIcon
  tone?: Tone
}) {
  return (
    <section className="ao-metric" data-tone={tone}>
      <div className="ao-metric-icon">
        <Icon className="size-5" aria-hidden="true" />
      </div>
      <div className="min-w-0 flex-1">
        <p className="ao-metric-label">{label}</p>
        <p className="ao-metric-value">{value}</p>
        {detail != null && <p className="ao-metric-detail">{detail}</p>}
      </div>
    </section>
  )
}

export function Panel({
  title,
  description,
  action,
  children,
  className,
}: {
  title: string
  description?: string
  action?: ReactNode
  children: ReactNode
  className?: string
}) {
  return (
    <section className={cn("ao-panel min-w-0", className)} aria-label={title}>
      <div className="ao-panel-heading">
        <div className="min-w-0">
          <h2>{title}</h2>
          {description && <p>{description}</p>}
        </div>
        {action}
      </div>
      {children}
    </section>
  )
}

export function ReadinessDistribution({
  summary,
  onSelect,
}: {
  summary: ReadinessSummaryPublic
  onSelect?: (state: string) => void
}) {
  const reduced = useReducedMotion()
  const data = [
    { label: "Ready", value: summary.ready, tone: "ready", state: "ready" },
    {
      label: "Attention required",
      value: summary.attention_required,
      tone: "attention",
      state: "attention_required",
    },
    {
      label: "Not ready",
      value: summary.not_ready,
      tone: "critical",
      state: "not_ready",
    },
    {
      label: "Insufficient evidence",
      value: summary.insufficient_evidence,
      tone: "neutral",
      state: "insufficient_evidence",
    },
  ] as const
  const total = data.reduce((sum, d) => sum + d.value, 0)
  return (
    <div className="ao-readiness-chart">
      <div
        className="relative mx-auto h-[190px] w-full max-w-[230px]"
        aria-hidden="true"
      >
        {total > 0 ? (
          <ResponsiveContainer width="100%" height="100%">
            <PieChart>
              <Pie
                data={data.filter((d) => d.value > 0)}
                dataKey="value"
                nameKey="label"
                innerRadius="64%"
                outerRadius="88%"
                stroke="var(--card)"
                strokeWidth={3}
                paddingAngle={2}
                isAnimationActive={!reduced}
                animationDuration={400}
              >
                {data
                  .filter((d) => d.value > 0)
                  .map((d) => (
                    <Cell key={d.label} fill={color[d.tone]} />
                  ))}
              </Pie>
              <Tooltip
                contentStyle={{
                  background: "var(--card)",
                  border: "1px solid var(--border)",
                  borderRadius: 10,
                  color: "var(--foreground)",
                }}
                itemStyle={{ color: "var(--foreground)" }}
              />
            </PieChart>
          </ResponsiveContainer>
        ) : (
          <div className="absolute inset-[12%] rounded-full border-[18px] border-muted" />
        )}
        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
          <strong className="text-3xl font-bold tabular-nums">{total}</strong>
          <span className="text-[11px] text-muted-foreground">
            Non-retired assets
          </span>
        </div>
      </div>
      <div className="min-w-0 space-y-1">
        {data.map((d) => {
          const content = (
            <>
              <span
                className="size-2.5 shrink-0 rounded-full"
                style={{ background: color[d.tone] }}
              />
              <span className="flex-1 text-left">{d.label}</span>
              <strong className="tabular-nums">{d.value}</strong>
              {onSelect && <ArrowRight className="size-3 opacity-60" />}
            </>
          )
          return onSelect ? (
            <button
              key={d.state}
              type="button"
              onClick={() => onSelect(d.state)}
              className="ao-chart-legend w-full hover:bg-muted"
            >
              {content}
            </button>
          ) : (
            <div className="ao-chart-legend" key={d.state}>
              {content}
            </div>
          )
        })}
        <p className="px-2 pt-2 text-xs text-muted-foreground">
          {summary.not_applicable} retired / not applicable, excluded
        </p>
      </div>
    </div>
  )
}

export function Distribution({
  segments,
  format = (value) => value.toLocaleString(),
}: {
  segments: Segment[]
  format?: (value: number) => string
}) {
  const positive = segments.filter(
    (s) => Number.isFinite(s.value) && s.value > 0,
  )
  const total = positive.reduce((sum, s) => sum + s.value, 0)
  return (
    <div className="space-y-3">
      <div
        className="flex h-3 overflow-hidden rounded-full bg-muted"
        aria-hidden="true"
      >
        {positive.map((s) => (
          <span
            key={s.label}
            title={s.label + ": " + format(s.value)}
            style={{
              width: (s.value / total) * 100 + "%",
              background: color[s.tone],
            }}
          />
        ))}
      </div>
      <div className="flex flex-wrap gap-x-4 gap-y-2">
        {segments.map((s) => (
          <div key={s.label} className="flex items-center gap-1.5 text-xs">
            <span
              className="size-2 rounded-full"
              style={{ background: color[s.tone] }}
            />
            <span className="text-muted-foreground">{s.label}</span>
            <strong className="tabular-nums">{format(s.value)}</strong>
          </div>
        ))}
      </div>
    </div>
  )
}

export function InventoryDistribution({
  summary,
}: {
  summary: AssetSummaryPublic
}) {
  return (
    <Distribution
      segments={[
        { label: "Active", value: summary.active, tone: "ready" },
        {
          label: "Maintenance",
          value: summary.in_maintenance,
          tone: "attention",
        },
        { label: "Draft", value: summary.draft, tone: "indigo" },
        { label: "Retired", value: summary.retired, tone: "neutral" },
      ]}
    />
  )
}

export function ComparisonBars({
  entries,
  currency,
}: {
  entries: { label: string; amount: number }[]
  currency: string
}) {
  const max = Math.max(0, ...entries.map((e) => Math.abs(e.amount)))
  return (
    <div className="space-y-4">
      {entries.map((e, i) => (
        <div key={e.label} className="space-y-1.5">
          <div className="flex flex-wrap justify-between gap-2 text-sm">
            <span>{e.label}</span>
            <strong className="tabular-nums">
              {formatMoney(e.amount, currency)}
            </strong>
          </div>
          <div className="h-3 overflow-hidden rounded-full bg-muted">
            <div
              className="h-full rounded-full"
              style={{
                width: max ? (Math.abs(e.amount) / max) * 100 + "%" : "0%",
                background: i === 0 ? color.indigo : color.ready,
              }}
            />
          </div>
        </div>
      ))}
    </div>
  )
}

export function formatMoney(value: number | string, currency: string) {
  const amount = Number(value)
  if (!Number.isFinite(amount)) return String(value)
  try {
    return new Intl.NumberFormat(undefined, {
      style: "currency",
      currency,
      maximumFractionDigits: 2,
    }).format(amount)
  } catch {
    return currency + " " + amount.toLocaleString()
  }
}

function PhotoImage({
  assetId,
  orgId,
  name,
}: {
  assetId: string
  orgId: string
  name: string
}) {
  const [url, setUrl] = useState<string>()
  useEffect(() => {
    const abort = new AbortController()
    let objectUrl: string | undefined
    setUrl(undefined)
    void ComplianceService.getAssetPhoto({
      path: { org_id: orgId, asset_id: assetId },
      responseType: "blob",
      signal: abort.signal,
    })
      .then((result) => {
        if (abort.signal.aborted || !(result.data instanceof Blob)) return
        objectUrl = URL.createObjectURL(result.data)
        setUrl(objectUrl)
      })
      .catch(() => {})
    return () => {
      abort.abort()
      if (objectUrl) URL.revokeObjectURL(objectUrl)
    }
  }, [assetId, orgId])
  return url ? (
    <img
      src={url}
      alt={name}
      onError={() => setUrl(undefined)}
      className="size-full object-cover"
    />
  ) : (
    <Package className="size-7 opacity-70" aria-hidden="true" />
  )
}

export function AssetVisual({
  name,
  photo,
  className,
  assetId,
  orgId,
  illustrative = false,
}: {
  name: string
  illustrative?: boolean
  assetId?: string
  orgId?: string
  photo?: string | null
  className?: string
}) {
  const Icon = /computer|server|workstation|network|laptop/i.test(name)
    ? Cpu
    : /generator|compressor|machine|pump|motor/i.test(name)
      ? Boxes
      : /instrument|microscope|calibrat|spectro|hplc/i.test(name)
        ? Activity
        : Package
  const category =
    /instrument|microscope|calibrat|spectro|hplc|lab|multimeter/i.test(name)
      ? "lab"
      : /generator|compressor|machine|machining|pump|motor|cnc|hvac/i.test(name)
        ? "industrial"
        : /computer|server|workstation|network|laptop|switch|firewall|storage/i.test(
              name,
            )
          ? "it"
          : /ups|electrical|panel|power/i.test(name)
            ? "electrical"
            : undefined
  return (
    <div className={cn("ao-asset-visual relative", className)}>
      {photo && assetId && orgId ? (
        <PhotoImage
          key={photo + assetId + orgId}
          name={name}
          assetId={assetId}
          orgId={orgId}
        />
      ) : illustrative && category ? (
        <>
          <div
            className="ao-equipment-illustration"
            data-category={category}
            aria-hidden="true"
          />
          <span className="ao-illustration-label">Category illustration</span>
        </>
      ) : (
        <Icon className="size-7 opacity-70" aria-hidden="true" />
      )}
    </div>
  )
}
