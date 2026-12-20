import { cn } from "@/lib/utils"

export interface OrbitalReadinessGaugeProps {
  /** Readiness score from 0 to 100. Pass null when no real score exists yet. */
  score: number | null
  label?: string
  deltaLabel?: string
  comparisonLabel?: string
  emptyMessage?: string
  className?: string
}

/**
 * Circular orbital readiness indicator matching 02-dashboard-dark / 03-dashboard-light.
 * Strictly data-driven: renders an honest empty state when score is null.
 */
export function OrbitalReadinessGauge({
  score,
  label = "Readiness",
  deltaLabel,
  comparisonLabel,
  emptyMessage = "No readiness data yet",
  className,
}: OrbitalReadinessGaugeProps) {
  const clamped = score === null ? null : Math.max(0, Math.min(100, score))
  const radius = 84
  const circumference = 2 * Math.PI * radius
  const dashOffset =
    clamped === null ? circumference : circumference * (1 - clamped / 100)

  return (
    <div
      className={cn(
        "relative flex size-[232px] shrink-0 items-center justify-center",
        className,
      )}
    >
      <svg
        viewBox="0 0 220 220"
        className="size-full -rotate-90"
        role="img"
        aria-label={
          clamped === null
            ? `${label}: ${emptyMessage}`
            : `${label}: ${Math.round(clamped)}%`
        }
      >
        <defs>
          <linearGradient
            id="orbital-readiness-grad"
            x1="0%"
            y1="0%"
            x2="100%"
            y2="100%"
          >
            <stop offset="0%" stopColor="var(--accent-teal)" />
            <stop offset="72%" stopColor="var(--ready)" />
            <stop offset="100%" stopColor="var(--primary)" />
          </linearGradient>
        </defs>

        {/* Subtle outer orbital halo */}
        <circle
          cx="110"
          cy="110"
          r="102"
          fill="none"
          stroke="var(--border)"
          strokeWidth="1"
          strokeDasharray="2 6"
          opacity="0.7"
        />

        {/* Track ring */}
        <circle
          cx="110"
          cy="110"
          r={radius}
          fill="none"
          stroke="var(--muted)"
          strokeWidth="12"
        />

        {/* Data-driven progress arc */}
        {clamped !== null ? (
          <circle
            cx="110"
            cy="110"
            r={radius}
            fill="none"
            stroke="url(#orbital-readiness-grad)"
            strokeWidth="12"
            strokeLinecap="round"
            strokeDasharray={circumference}
            strokeDashoffset={dashOffset}
            className="transition-[stroke-dashoffset] duration-500 ease-out"
          />
        ) : null}
      </svg>

      {/* Center readout */}
      <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center px-6 text-center">
        <span className="text-xs font-medium text-muted-foreground">
          {label}
        </span>
        {clamped === null ? (
          <>
            <span className="orbital-mono mt-1 text-2xl font-semibold text-muted-foreground">
              —
            </span>
            <span className="mt-1 text-[11px] leading-snug text-muted-foreground">
              {emptyMessage}
            </span>
          </>
        ) : (
          <>
            <span className="orbital-mono mt-0.5 text-[2.25rem] font-bold leading-none tracking-[-0.03em] text-foreground">
              {Math.round(clamped)}%
            </span>
            {deltaLabel ? (
              <span className="mt-2 inline-flex items-center rounded-full border border-ready-border bg-ready-bg px-2 py-0.5 text-[11px] font-semibold text-ready">
                {deltaLabel}
              </span>
            ) : null}
            {comparisonLabel ? (
              <span className="mt-1 text-[11px] text-muted-foreground">
                {comparisonLabel}
              </span>
            ) : null}
          </>
        )}
      </div>
    </div>
  )
}
