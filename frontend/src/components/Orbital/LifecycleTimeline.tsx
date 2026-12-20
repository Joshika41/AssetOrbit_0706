import { Check, Circle, Clock } from "lucide-react"

import { EmptyState } from "@/components/Common/StateFeedback"
import { cn } from "@/lib/utils"

export interface LifecycleEvent {
  id: string
  label: string
  dateLabel: string
  detail?: string
  state: "completed" | "due" | "upcoming"
}

export interface LifecycleTimelineProps {
  title?: string
  description?: string
  events: LifecycleEvent[]
  className?: string
}

/**
 * Connected lifecycle timeline matching 04-digital-asset-passport.png.
 * Adapts from horizontal rail on desktop to vertical stack on narrow screens.
 */
export function LifecycleTimeline({
  title = "Asset Lifecycle",
  description = "Key events in this asset's life, in order.",
  events,
  className,
}: LifecycleTimelineProps) {
  return (
    <section
      aria-label={title}
      className={cn(
        "rounded-xl border border-border bg-card p-5 orbital-shadow-subtle",
        className,
      )}
    >
      <div className="mb-5">
        <h2
          className="text-base font-semibold tracking-[-0.01em] text-foreground"
          style={{ fontFamily: "var(--font-display)" }}
        >
          {title}
        </h2>
        {description ? (
          <p className="mt-0.5 text-xs text-muted-foreground">{description}</p>
        ) : null}
      </div>

      {events.length === 0 ? (
        <EmptyState
          title="No lifecycle events yet"
          description="Acquisitions, transfers, inspections, and maintenance completions will appear in chronological order."
          className="py-8"
        />
      ) : (
        <ol className="relative flex flex-col gap-5 md:flex-row md:items-start md:gap-4">
          {events.map((event, index) => {
            const isLast = index === events.length - 1
            return (
              <li
                key={event.id}
                className="relative flex gap-3.5 md:flex-1 md:flex-col md:gap-2.5"
              >
                {/* Connector rail */}
                {!isLast ? (
                  <span
                    aria-hidden="true"
                    className={cn(
                      "absolute left-[11px] top-6 h-[calc(100%+4px)] w-px md:left-6 md:top-[11px] md:h-px md:w-[calc(100%-8px)]",
                      event.state === "completed"
                        ? "bg-accent-teal/60"
                        : "bg-border",
                    )}
                  />
                ) : null}

                {/* Node */}
                <span
                  className={cn(
                    "relative z-10 flex size-6 shrink-0 items-center justify-center rounded-full border",
                    event.state === "completed"
                      ? "border-ready-border bg-ready-bg text-ready"
                      : event.state === "due"
                        ? "border-attention-border bg-attention-bg text-attention"
                        : "border-border bg-muted text-muted-foreground",
                  )}
                >
                  {event.state === "completed" ? (
                    <Check className="size-3.5" aria-hidden="true" />
                  ) : event.state === "due" ? (
                    <Clock className="size-3" aria-hidden="true" />
                  ) : (
                    <Circle className="size-2.5" aria-hidden="true" />
                  )}
                </span>

                {/* Copy */}
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-foreground">
                    {event.label}
                  </p>
                  <p
                    className={cn(
                      "orbital-mono text-xs",
                      event.state === "due"
                        ? "text-attention"
                        : "text-muted-foreground",
                    )}
                  >
                    {event.dateLabel}
                  </p>
                  {event.detail ? (
                    <p className="mt-0.5 text-xs text-muted-foreground">
                      {event.detail}
                    </p>
                  ) : null}
                </div>
              </li>
            )
          })}
        </ol>
      )}
    </section>
  )
}
