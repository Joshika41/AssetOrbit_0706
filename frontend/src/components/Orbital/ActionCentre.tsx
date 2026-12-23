import { Link } from "@tanstack/react-router"
import {
  ArrowDown,
  ArrowUpRight,
  ChevronDown,
  Crosshair,
  Network,
  Search,
} from "lucide-react"
import { useState } from "react"
import type { RecommendedAction as Action } from "@/client"
import { OrbitGraph } from "@/components/Orbital/OrbitGraph"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { cn } from "@/lib/utils"

const types: Record<string, string> = {
  work_order: "Work order",
  preventive_schedule: "Preventive maintenance",
  compliance_requirement: "Compliance",
  inspection: "Inspection",
  asset: "Asset lifecycle",
}
const tones = {
  critical:
    "border-rose-500/40 bg-rose-500/10 text-rose-800 dark:text-rose-300",
  high: "border-orange-500/40 bg-orange-500/10 text-orange-800 dark:text-orange-300",
  medium: "border-sky-500/40 bg-sky-500/10 text-sky-800 dark:text-sky-300",
  low: "border-border bg-muted text-muted-foreground",
}
const id = (a: Action) => [a.record_type, a.asset_id, a.record_id].join("-")

export function sourceLink(a: Action) {
  if (a.record_type === "asset")
    return { to: "/assets/$assetId" as const, params: { assetId: a.asset_id } }
  if (a.record_type === "compliance_requirement")
    return { to: "/compliance" as const, hash: id(a) }
  return { to: "/maintenance" as const, hash: id(a) }
}

function Priority({ a }: { a: Action }) {
  return (
    <span
      className={cn(
        "inline-flex items-center rounded-md border px-2 py-0.5 text-xs font-semibold capitalize",
        tones[a.priority],
      )}
    >
      {a.priority}
    </span>
  )
}

function Deadline({ a }: { a: Action }) {
  if (!a.due_date) return <span>No deadline recorded</span>
  return (
    <time
      dateTime={a.due_date}
      className={cn(
        a.deadline_status === "overdue" && "text-rose-800 dark:text-rose-300",
      )}
    >
      {a.deadline_status === "overdue" ? "Overdue" : "Due"} ·{" "}
      {new Date(a.due_date).toLocaleString(undefined, {
        month: "short",
        day: "numeric",
        year: "numeric",
        hour: "2-digit",
        minute: "2-digit",
      })}
    </time>
  )
}

function Tools({ a }: { a: Action }) {
  return (
    <>
      {a.intervention && (
        <OrbitGraph
          compact
          simulation
          assetId={a.asset_id}
          intervention={a.intervention}
          label="Simulate impact"
        />
      )}
      {a.direct > 0 && (
        <OrbitGraph compact assetId={a.asset_id} label="Explore dependencies" />
      )}
    </>
  )
}

type Props = { items: Action[]; loading: boolean; error: boolean }

export function FocusToday({ items, loading, error }: Props) {
  if (error) return null
  return (
    <section aria-label="Focus today" className="min-w-0 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="flex items-center gap-2 font-semibold text-lg">
          <Crosshair className="size-5 text-teal-700 dark:text-teal-300" />
          Focus today
        </h2>
        <a
          href="#action-queue"
          className="inline-flex items-center gap-1 text-sm font-semibold text-teal-800 hover:underline dark:text-teal-300"
        >
          Full queue {loading ? "" : `(${items.length})`}{" "}
          <ArrowDown className="size-4" />
        </a>
      </div>
      {loading ? (
        <p role="status">Loading recommendations…</p>
      ) : !items.length ? (
        <p>No blockers or warnings recorded. Check evidence coverage below.</p>
      ) : (
        <ol className="grid gap-3 lg:grid-cols-3">
          {items.slice(0, 3).map((a, i) => (
            <li
              key={id(a)}
              className="flex min-w-0 flex-col gap-2 rounded-xl border border-teal-700/25 bg-card bg-linear-to-br from-teal-500/8 to-transparent p-4 shadow-sm dark:border-teal-200/20"
            >
              <div className="flex items-center gap-2">
                <span className="orbital-mono font-bold text-teal-800 dark:text-teal-300">
                  0{i + 1}
                </span>
                <span className="orbital-mono mr-auto text-xs">
                  {a.asset_code}
                </span>
                <Priority a={a} />
              </div>
              <div className="grow [overflow-wrap:anywhere]">
                <h3 className="text-base font-semibold">
                  {a.recommended_action}
                </h3>
                <p className="text-sm">{a.asset_name}</p>
                <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
                  {a.title}
                </p>
              </div>
              <div className="text-xs text-muted-foreground">
                <p className="mb-1">
                  {a.severity === "blocker" ? "Blocker" : "Warning"} ·{" "}
                  {a.asset_criticality} asset criticality
                  {a.direct > 0 && ` · ${a.direct + a.indirect} downstream`}
                </p>
                <Deadline a={a} />
              </div>
              <div className="flex flex-wrap items-start gap-2 border-t pt-2 lg:min-h-20">
                <Button
                  variant="link"
                  size="sm"
                  className="h-8 px-0 text-xs text-teal-800 dark:text-teal-300"
                  asChild
                >
                  <Link {...sourceLink(a)}>
                    View evidence <ArrowUpRight />
                  </Link>
                </Button>
                <Tools a={a} />
              </div>
            </li>
          ))}
        </ol>
      )}
    </section>
  )
}

function Filter({
  label,
  options,
  value,
  change,
}: {
  label: string
  options: Record<string, string>
  value: string
  change: (s: string) => void
}) {
  return (
    <select
      aria-label={label}
      value={value}
      onChange={(e) => change(e.target.value)}
      className={cn(
        "h-9 min-w-0 rounded-md border bg-card px-2 text-sm focus-visible:outline-2 focus-visible:outline-ring",
        value && "border-teal-600 text-teal-800 dark:text-teal-300",
      )}
    >
      <option value="">{label}</option>
      {Object.entries(options).map(([key, text]) => (
        <option key={key} value={key}>
          {text}
        </option>
      ))}
    </select>
  )
}

export function ActionCentre({
  items,
  loading,
  error,
  retry,
  brief,
  canAct,
}: Props & {
  retry: () => void
  brief: (asset: string) => void
  canAct: boolean
}) {
  const [search, setSearch] = useState("")
  const [tier, setTier] = useState("")
  const [type, setType] = useState("")
  const [severity, setSeverity] = useState("")
  const [overdue, setOverdue] = useState(false)
  const [expanded, setExpanded] = useState("")
  const [all, setAll] = useState(false)
  const query = search.trim().toLowerCase()
  const filtered = items.filter(
    (a) =>
      (!tier || tier === a.priority) &&
      (!type || type === a.record_type) &&
      (!severity || severity === a.severity) &&
      (!overdue || a.deadline_status === "overdue") &&
      [a.asset_code, a.asset_name, a.title, a.detail, a.recommended_action]
        .join(" ")
        .toLowerCase()
        .includes(query),
  )
  const filters = [query, tier, type, severity, overdue].filter(Boolean).length
  function clear() {
    setSearch("")
    setTier("")
    setType("")
    setSeverity("")
    setOverdue(false)
    setAll(false)
  }
  return (
    <section
      id="action-queue"
      aria-label="Intelligent Action Centre"
      className="min-w-0 scroll-mt-20 rounded-xl border bg-card p-4 sm:p-5"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="font-semibold text-lg">Intelligent Action Centre</h2>
        {!loading && !error && (
          <p role="status" className="text-xs text-muted-foreground">
            {filtered.length} matching of {items.length} actions ·{" "}
            {new Set(filtered.map((a) => a.asset_id)).size} affected assets ·
            Highest priority first
          </p>
        )}
      </div>
      <details className="mt-2 text-xs text-muted-foreground">
        <summary className="w-fit cursor-pointer font-medium text-teal-800 dark:text-teal-300">
          How priorities work
        </summary>
        <div className="mt-2 max-w-[85ch] space-y-1 leading-relaxed">
          <p>
            Blockers come first. Critical covers failed inspections, high or
            critical work orders, critical equipment, deadlines overdue by at
            least seven days, and high-criticality equipment with visible
            downstream links. Other blockers are High.
          </p>
          <p>
            Warnings are Medium. Low applies only beyond 72 hours on low or
            medium criticality equipment without visible downstream links and
            with low work priority or no work order.
          </p>
          <p>
            Ties use work priority, asset criticality, deadline and visible
            exposure. A missing deadline stays unknown. Missing links do not
            establish independence.
          </p>
        </div>
      </details>
      <div className="my-4 flex flex-wrap items-center gap-2">
        <div className="relative min-w-0 flex-[1_1_16rem]">
          <Search className="absolute left-3 top-2.5 size-4 text-muted-foreground" />
          <Input
            className="pl-9"
            aria-label="Search action queue"
            placeholder="Search equipment or issue"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
        <Filter
          label="All priorities"
          options={{
            critical: "Critical",
            high: "High",
            medium: "Medium",
            low: "Low",
          }}
          value={tier}
          change={setTier}
        />
        <Filter
          label="All issues"
          options={types}
          value={type}
          change={setType}
        />
        <Filter
          label="All findings"
          options={{ blocker: "Blockers", warning: "Warnings" }}
          value={severity}
          change={setSeverity}
        />
        <label className="inline-flex h-9 items-center gap-2 text-sm">
          <input
            type="checkbox"
            checked={overdue}
            onChange={(e) => setOverdue(e.target.checked)}
          />
          Overdue
        </label>
        {filters > 0 && (
          <Button size="sm" variant="ghost" onClick={clear}>
            Reset filters ({filters})
          </Button>
        )}
      </div>
      {error ? (
        <Button variant="outline" onClick={retry}>
          Retry loading actions
        </Button>
      ) : loading ? (
        <p role="status">Loading action queue…</p>
      ) : !filtered.length ? (
        <p className="py-4">
          {items.length
            ? "No actions match these filters."
            : "No recorded findings require action."}
        </p>
      ) : (
        <ol className="divide-y border-y">
          {(all ? filtered : filtered.slice(0, 8)).map((a) => {
            const key = id(a),
              open = expanded === key,
              total = a.direct + a.indirect
            return (
              <li
                key={key}
                className="scroll-mt-16 py-3 [overflow-wrap:anywhere]"
              >
                <div className="grid items-center gap-2 lg:grid-cols-[6rem_1.3fr_2fr_1fr_auto] lg:gap-4">
                  <div className="flex items-center gap-2 lg:block">
                    <Priority a={a} />
                    <p className="text-xs capitalize text-muted-foreground lg:mt-1">
                      {a.severity}
                    </p>
                  </div>
                  <Link
                    to="/assets/$assetId"
                    params={{ assetId: a.asset_id }}
                    className="text-sm hover:underline"
                  >
                    <span className="orbital-mono block text-xs text-teal-800 dark:text-teal-300">
                      {a.asset_code}
                    </span>
                    {a.asset_name}
                  </Link>
                  <div>
                    <h3 className="text-sm font-semibold">
                      {a.recommended_action}
                    </h3>
                    <p className="text-xs leading-relaxed text-muted-foreground">
                      {a.title}
                    </p>
                  </div>
                  <div className="space-y-1 text-xs text-muted-foreground">
                    <Deadline a={a} />
                    {total > 0 && (
                      <p className="flex items-center gap-1">
                        <Network className="size-3" />
                        {total} downstream
                      </p>
                    )}
                  </div>
                  <Button
                    variant="ghost"
                    size="sm"
                    className="justify-self-start text-xs"
                    aria-expanded={open}
                    aria-controls={key}
                    onClick={() => setExpanded(open ? "" : key)}
                  >
                    Why this priority?{" "}
                    <ChevronDown className={open ? "rotate-180" : ""} />
                  </Button>
                </div>
                <div hidden={!open} id={key}>
                  {open && (
                    <div className="mt-3 space-y-3 rounded-lg border bg-muted/35 p-4 text-sm">
                      <div className="grid gap-3 md:grid-cols-3">
                        <div>
                          <h4 className="mb-1 font-semibold">
                            Priority rationale
                          </h4>
                          {a.reason}
                          <p className="mt-1 text-xs capitalize">
                            Readiness · {a.readiness.replace(/_/g, " ")}
                          </p>
                        </div>
                        <div>
                          <h4 className="mb-1 font-semibold">
                            {types[a.record_type]} evidence
                          </h4>
                          {a.detail}
                          <p className="mt-1 text-xs">
                            {canAct
                              ? "Review the source record before acting."
                              : "Read-only review. Refer changes to an authorized operator."}
                          </p>
                        </div>
                        <div>
                          <h4 className="mb-1 font-semibold">
                            Potential downstream exposure
                          </h4>
                          {total
                            ? `${a.direct} direct · ${a.indirect} indirect · ${total} unique. Recorded links do not confirm disruption.`
                            : "No visible downstream links recorded. Independence is unconfirmed."}
                        </div>
                      </div>
                      <div className="flex flex-wrap items-center gap-2">
                        <Button asChild size="sm" className="text-xs">
                          <Link {...sourceLink(a)}>
                            View evidence <ArrowUpRight />
                          </Link>
                        </Button>
                        <Tools a={a} />
                        <Button
                          variant="ghost"
                          size="sm"
                          className="text-xs"
                          onClick={() => brief(a.asset_id)}
                        >
                          Open OrbitBrief
                        </Button>
                      </div>
                    </div>
                  )}
                </div>
              </li>
            )
          })}
        </ol>
      )}
      {filtered.length > 8 && (
        <Button
          variant="ghost"
          className="mt-2 w-full"
          onClick={() => setAll(!all)}
        >
          {all ? "Show first 8" : `Show all ${filtered.length} actions`}
        </Button>
      )}
      <p className="mt-3 text-xs text-muted-foreground">
        One action per finding per asset. Priority guides review. It does not
        account for staffing or repair time.
      </p>
    </section>
  )
}
