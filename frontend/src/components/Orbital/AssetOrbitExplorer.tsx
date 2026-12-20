import {
  Activity,
  DollarSign,
  History,
  IdCard,
  ShieldCheck,
  Wrench,
} from "lucide-react"

import type { SemanticStatus } from "@/components/Common/StatusBadge"
import { cn } from "@/lib/utils"

export type OrbitDomainKey =
  | "identity"
  | "maintenance"
  | "compliance"
  | "readiness"
  | "costs"
  | "history"

export interface OrbitDomainNode {
  key: OrbitDomainKey
  label: string
  status?: SemanticStatus
  summary?: string
}

export interface AssetOrbitExplorerProps {
  assetTag: string
  assetName: string
  domains?: OrbitDomainNode[]
  activeDomain?: OrbitDomainKey
  onSelectDomain?: (key: OrbitDomainKey) => void
  className?: string
}

const DEFAULT_DOMAINS: OrbitDomainNode[] = [
  { key: "identity", label: "Identity", status: "neutral" },
  { key: "maintenance", label: "Maintenance", status: "neutral" },
  { key: "compliance", label: "Compliance", status: "neutral" },
  { key: "readiness", label: "Readiness", status: "neutral" },
  { key: "costs", label: "Costs", status: "neutral" },
  { key: "history", label: "History", status: "neutral" },
]

const DOMAIN_ICONS: Record<
  OrbitDomainKey,
  React.FC<React.SVGProps<SVGSVGElement>>
> = {
  identity: IdCard,
  maintenance: Wrench,
  compliance: ShieldCheck,
  readiness: Activity,
  costs: DollarSign,
  history: History,
}

const NODE_POSITIONS: Record<OrbitDomainKey, { x: string; y: string }> = {
  identity: { x: "50%", y: "14%" },
  maintenance: { x: "83%", y: "32%" },
  compliance: { x: "83%", y: "68%" },
  readiness: { x: "50%", y: "86%" },
  costs: { x: "17%", y: "68%" },
  history: { x: "17%", y: "32%" },
}

const STATUS_RING: Record<SemanticStatus, string> = {
  ready: "border-ready-border bg-ready-bg/80 text-ready",
  attention: "border-attention-border bg-attention-bg/90 text-attention",
  critical: "border-critical-border bg-critical-bg/90 text-critical",
  info: "border-info-border bg-info-bg/80 text-info",
  neutral: "border-border bg-card text-foreground",
}

/**
 * Accessible interactive orbital view matching 04-digital-asset-passport.png.
 * Lightweight SVG rings + keyboard-tabbable button nodes; no WebGL or extra libraries.
 */
export function AssetOrbitExplorer({
  assetTag,
  assetName,
  domains = DEFAULT_DOMAINS,
  activeDomain,
  onSelectDomain,
  className,
}: AssetOrbitExplorerProps) {
  return (
    <section
      aria-label="Asset Orbit Explorer"
      className={cn(
        "rounded-xl border border-border bg-card p-5 orbital-shadow-subtle",
        className,
      )}
    >
      <div className="mb-3">
        <h2
          className="text-base font-semibold tracking-[-0.01em] text-foreground"
          style={{ fontFamily: "var(--font-display)" }}
        >
          Asset Orbit Explorer
        </h2>
        <p className="mt-0.5 text-xs text-muted-foreground">
          A connected view of this asset's key domains, status, and
          relationships.
        </p>
      </div>

      <div className="relative mx-auto aspect-[4/3] w-full max-w-[440px]">
        {/* Decorative lightweight orbital rings */}
        <svg
          viewBox="0 0 440 330"
          fill="none"
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 size-full"
        >
          <circle
            cx="220"
            cy="165"
            r="128"
            stroke="var(--border)"
            strokeWidth="1"
          />
          <circle
            cx="220"
            cy="165"
            r="96"
            stroke="var(--accent-teal)"
            strokeOpacity="0.28"
            strokeWidth="1"
            strokeDasharray="3 5"
          />
          {/* Subtle spokes to each node */}
          {[
            [220, 48],
            [364, 106],
            [364, 224],
            [220, 282],
            [76, 224],
            [76, 106],
          ].map(([tx, ty]) => (
            <line
              key={`${tx}-${ty}`}
              x1="220"
              y1="165"
              x2={tx}
              y2={ty}
              stroke="var(--border)"
              strokeWidth="1"
            />
          ))}
        </svg>

        {/* Central asset node */}
        <div className="absolute left-1/2 top-1/2 flex size-[118px] -translate-x-1/2 -translate-y-1/2 flex-col items-center justify-center rounded-full border-2 border-accent-teal/80 bg-card p-3 text-center shadow-sm">
          <span className="orbital-mono text-xs font-bold text-foreground">
            {assetTag}
          </span>
          <span className="mt-0.5 line-clamp-2 text-[11px] leading-tight text-muted-foreground">
            {assetName}
          </span>
        </div>

        {/* Interactive keyboard-tabbable domain nodes */}
        {domains.map((domain) => {
          const Icon = DOMAIN_ICONS[domain.key]
          const pos = NODE_POSITIONS[domain.key]
          const isActive = activeDomain === domain.key
          const status = domain.status ?? "neutral"

          return (
            <button
              key={domain.key}
              type="button"
              onClick={() => onSelectDomain?.(domain.key)}
              aria-pressed={isActive}
              aria-label={`${domain.label}${domain.summary ? `: ${domain.summary}` : ""}`}
              style={{ left: pos.x, top: pos.y }}
              className={cn(
                "absolute flex -translate-x-1/2 -translate-y-1/2 flex-col items-center gap-1 rounded-xl p-1 transition-transform hover:scale-105 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
              )}
            >
              <span
                className={cn(
                  "flex size-10 items-center justify-center rounded-full border transition-colors",
                  isActive
                    ? "border-primary bg-primary/15 text-primary ring-2 ring-primary/30"
                    : STATUS_RING[status],
                )}
              >
                <Icon className="size-4" aria-hidden="true" />
              </span>
              <span
                className={cn(
                  "rounded-md border px-2 py-0.5 text-[11px] font-semibold whitespace-nowrap",
                  isActive
                    ? "border-primary/40 bg-primary/12 text-foreground"
                    : "border-border bg-card/95 text-muted-foreground",
                )}
              >
                {domain.label}
              </span>
            </button>
          )
        })}
      </div>
    </section>
  )
}
