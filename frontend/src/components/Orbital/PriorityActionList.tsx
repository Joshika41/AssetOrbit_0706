import {
  AlertTriangle,
  CalendarClock,
  CheckCircle2,
  ChevronRight,
  Wrench,
  XCircle,
} from "lucide-react"

import { EmptyState } from "@/components/Common/StateFeedback"
import type { SemanticStatus } from "@/components/Common/StatusBadge"
import { cn } from "@/lib/utils"

export interface PriorityActionItem {
  id: string
  title: string
  description: string
  severity: SemanticStatus
  kind?: "fault" | "maintenance" | "compliance" | "general"
  onSelect?: () => void
}

const SEVERITY_ICON_WRAP: Record<SemanticStatus, string> = {
  critical: "border-critical-border bg-critical-bg text-critical",
  attention: "border-attention-border bg-attention-bg text-attention",
  ready: "border-ready-border bg-ready-bg text-ready",
  info: "border-info-border bg-info-bg text-info",
  neutral: "border-border bg-muted text-muted-foreground",
}

function ActionIcon({
  severity,
  kind,
}: {
  severity: SemanticStatus
  kind?: PriorityActionItem["kind"]
}) {
  if (kind === "maintenance") {
    return <Wrench className="size-4" aria-hidden="true" />
  }
  if (kind === "compliance") {
    return <CalendarClock className="size-4" aria-hidden="true" />
  }
  switch (severity) {
    case "critical":
      return <XCircle className="size-4" aria-hidden="true" />
    case "attention":
      return <AlertTriangle className="size-4" aria-hidden="true" />
    case "ready":
      return <CheckCircle2 className="size-4" aria-hidden="true" />
    default:
      return <CalendarClock className="size-4" aria-hidden="true" />
  }
}

export interface PriorityActionListProps {
  title?: string
  actions: PriorityActionItem[]
  headerAction?: React.ReactNode
  emptyTitle?: string
  emptyDescription?: string
  className?: string
}

/**
 * Priority action queue matching 02-dashboard-dark / 03-dashboard-light.
 * Displays an instructive empty state until real backend actions are supplied.
 */
export function PriorityActionList({
  title = "Priority actions",
  actions,
  headerAction,
  emptyTitle = "No priority actions",
  emptyDescription = "Overdue maintenance, expiring certificates, and readiness blockers will appear here.",
  className,
}: PriorityActionListProps) {
  return (
    <section
      aria-label={title}
      className={cn(
        "flex flex-col rounded-xl border border-border bg-card p-5 orbital-shadow-subtle",
        className,
      )}
    >
      <div className="mb-4 flex items-center justify-between gap-3">
        <h2
          className="text-base font-semibold tracking-[-0.01em] text-foreground"
          style={{ fontFamily: "var(--font-display)" }}
        >
          {title}
        </h2>
        {headerAction}
      </div>

      {actions.length === 0 ? (
        <EmptyState
          title={emptyTitle}
          description={emptyDescription}
          className="border-dashed py-8"
        />
      ) : (
        <ul className="divide-y divide-border">
          {actions.map((action) => {
            const inner = (
              <div className="flex w-full items-start gap-3 py-3 text-left">
                <span
                  className={cn(
                    "mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-lg border",
                    SEVERITY_ICON_WRAP[action.severity],
                  )}
                >
                  <ActionIcon severity={action.severity} kind={action.kind} />
                </span>
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-semibold text-foreground">
                    {action.title}
                  </p>
                  <p className="mt-0.5 text-xs leading-relaxed text-muted-foreground">
                    {action.description}
                  </p>
                </div>
                {action.onSelect ? (
                  <ChevronRight
                    className="mt-2 size-4 shrink-0 text-muted-foreground transition-transform group-hover:translate-x-0.5"
                    aria-hidden="true"
                  />
                ) : null}
              </div>
            )

            return (
              <li key={action.id} className="group">
                {action.onSelect ? (
                  <button
                    type="button"
                    onClick={action.onSelect}
                    className="w-full rounded-md px-1 -mx-1 transition-colors hover:bg-accent/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  >
                    {inner}
                  </button>
                ) : (
                  inner
                )}
              </li>
            )
          })}
        </ul>
      )}
    </section>
  )
}
