import { keepPreviousData, useQuery } from "@tanstack/react-query"
import { isAxiosError } from "axios"
import {
  ArrowRight,
  CalendarClock,
  Check,
  CheckCircle2,
  ChevronDown,
  CircleAlert,
  FileCheck2,
  Network,
  RotateCcw,
  ShieldCheck,
  TriangleAlert,
  Wrench,
} from "lucide-react"
import { type ReactNode, useEffect, useRef, useState } from "react"
import {
  type AssetReadinessPublic,
  type Graph,
  type ReadinessFinding,
  ReadinessService,
  type ReadinessState,
  type Scenario,
} from "@/client"
import { Button } from "@/components/ui/button"
import { cn } from "@/lib/utils"

const display: Record<ReadinessState, [string, string]> = {
  ready: ["Ready", "text-ready"],
  not_ready: ["Not ready", "text-critical"],
  attention_required: ["Attention required", "text-attention"],
  not_applicable: ["Retired", "text-muted-foreground"],
  insufficient_evidence: ["Insufficient evidence", "text-muted-foreground"],
}
const icons = {
  work_order: Wrench,
  maintenance: CalendarClock,
  compliance: FileCheck2,
}
const plural = (count: number, word: string) =>
  `${count} ${word}${count === 1 ? "" : "s"}`

function State({
  value,
  projected = false,
}: {
  value: AssetReadinessPublic
  projected?: boolean
}) {
  const [name, tone] = display[value.state]
  return (
    <div
      className={cn(
        "min-w-0 flex-1 rounded-xl border bg-card p-3 sm:p-4",
        projected && "border-teal-700/40 bg-teal-500/5 dark:border-teal-300/40",
      )}
    >
      <div className="orbital-mono text-[11px] uppercase tracking-wider text-muted-foreground">
        {projected ? "Hypothetical" : "Recorded"}
      </div>
      <div
        key={value.state}
        className={cn(
          "my-1 text-lg font-bold leading-tight sm:text-2xl motion-safe:animate-in motion-safe:fade-in motion-safe:duration-300",
          tone,
        )}
      >
        {name}
      </div>
      <div className="text-xs font-medium leading-5">
        {plural(value.blockers.length, "blocker")} ·{" "}
        {plural(value.warnings.length, "warning")}
      </div>
      <div className="mt-1 text-xs capitalize text-muted-foreground">
        {value.lifecycle_status.replace("_", " ")}
      </div>
    </div>
  )
}

function Finding({ item, added }: { item: ReadinessFinding; added: boolean }) {
  const critical = item.severity === "blocker"
  const Icon = critical ? CircleAlert : TriangleAlert
  return (
    <li className="flex items-start gap-2 py-2.5">
      <Icon
        aria-hidden
        className={cn(
          "mt-0.5 size-4 shrink-0",
          critical ? "text-critical" : "text-attention",
        )}
      />
      <div className="min-w-0 [overflow-wrap:anywhere]">
        <p className="font-semibold">{item.title}</p>
        <p className="mt-0.5 text-xs leading-5 text-muted-foreground">
          {added ? "New " : ""}
          {item.severity} · {item.detail}
        </p>
      </div>
    </li>
  )
}

export function OrbitSim({
  org,
  assetId,
  intervention,
  graph,
  focus,
  exit,
  children,
}: {
  org: string
  assetId: string
  intervention?: string
  graph: Graph
  focus: (id: string) => void
  exit: () => void
  children: ReactNode
}) {
  const [scenario, setScenario] = useState<Scenario>({ selected: [] })
  const { selected } = scenario
  const result = useQuery({
    queryKey: ["org", org, "orbitsim", assetId, scenario],
    queryFn: async ({ signal }) =>
      (
        await ReadinessService.simulateReadiness({
          path: { org_id: org, asset_id: assetId },
          body: scenario,
          signal,
        })
      ).data,
    gcTime: 0,
    staleTime: 0,
    retry: false,
    placeholderData: keepPreviousData,
  })
  const sim = result.data
  const pending = useRef(intervention)
  useEffect(() => {
    if (!sim || !pending.current) return
    const key = pending.current
    pending.current = undefined
    if (sim.options.some((option) => option.key === key)) {
      setScenario({ selected: [key], revision: sim.revision })
    }
  }, [sim])
  const reset = () => {
    if (selected.length) setScenario({ selected: [] })
    else void result.refetch()
  }
  const asset = graph.assets.find((a) => a.id === assetId)!
  const direct = graph.downstream.steps.filter(
    (step) => step.distance === 1,
  ).length
  const findings = sim ? [...sim.after.blockers, ...sim.after.warnings] : []
  return (
    <div className="min-w-0 overflow-y-auto overscroll-contain text-sm">
      <div className="h-0.5" style={{ background: "var(--ao-liquid-edge)" }} />
      <div
        className="space-y-5 p-4 sm:p-6"
        style={{
          background:
            "radial-gradient(ellipse at 85% 0%,color-mix(in srgb,var(--holographic-teal) 10%,transparent),transparent 50%)",
        }}
      >
        <div className="flex flex-wrap items-end gap-3">
          <label className="min-w-0 flex-1 basis-72 text-xs font-semibold">
            Equipment{" "}
            {graph.edges.some((e) => e.synthetic) && (
              <span className="ml-2 rounded-md bg-amber-100 px-2 py-0.5 font-medium text-amber-950 dark:bg-amber-950 dark:text-amber-200">
                Synthetic demo
              </span>
            )}
            <select
              value={assetId}
              onChange={(e) => focus(e.target.value)}
              className="mt-1.5 block w-full rounded-lg border bg-card p-2.5 text-sm focus-visible:outline-primary"
            >
              {graph.assets.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.asset_code} · {a.name}
                </option>
              ))}
            </select>
          </label>
          <Button variant="outline" onClick={reset}>
            <RotateCcw /> Reset simulation
          </Button>
          <Button variant="outline" onClick={exit}>
            <Network />
            Open OrbitGraph
          </Button>
        </div>
        {result.isError ? (
          <p role="alert" className="rounded-xl border p-4">
            {isAxiosError(result.error) && result.error.response?.status === 409
              ? "Evidence changed. Reset the simulation to load the latest records."
              : "Could not evaluate this equipment. Reset to retry."}
          </p>
        ) : !sim ? (
          <p role="status">Loading the recorded assessment…</p>
        ) : (
          <div className="grid min-w-0 gap-5 lg:grid-cols-[minmax(0,0.92fr)_minmax(0,1.08fr)]">
            <section className="min-w-0 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-lg font-bold">Interventions</h2>
                <span className="orbital-mono text-xs text-muted-foreground">
                  {selected.length} selected
                </span>
              </div>
              <p className="text-muted-foreground">
                Select one or more assumptions to compare the outcome.
              </p>
              {sim.options.length === 0 && (
                <div className="rounded-xl border bg-card p-5">
                  {sim.before.state === "not_applicable"
                    ? "Retired equipment is excluded from operational readiness."
                    : sim.before.state === "insufficient_evidence"
                      ? "There is too little recorded evidence to model an intervention."
                      : "No eligible work, scheduled maintenance or mandatory documents to simulate."}
                </div>
              )}
              {sim.options.map((o) => {
                const checked = selected.includes(o.key)
                const Icon = icons[o.kind]
                return (
                  <label
                    key={o.key}
                    className={cn(
                      "flex cursor-pointer items-start gap-3 rounded-xl border bg-card p-4 shadow-sm transition-colors hover:border-teal-600 focus-within:ring-2 focus-within:ring-ring motion-reduce:transition-none",
                      checked &&
                        "border-teal-600 bg-teal-500/10 dark:border-teal-300",
                    )}
                  >
                    <input
                      type="checkbox"
                      className="mt-1 size-4 shrink-0 accent-teal-700 dark:accent-teal-300"
                      checked={checked}
                      onChange={() =>
                        setScenario({
                          revision: sim.revision,
                          selected: checked
                            ? selected.filter((k) => k !== o.key)
                            : [...selected, o.key],
                        })
                      }
                    />
                    <span className="min-w-0 flex-1 space-y-2 [overflow-wrap:anywhere]">
                      <span className="flex flex-wrap items-center gap-2 text-xs">
                        <Icon className="size-4 text-teal-800 dark:text-teal-200" />
                        <span className="capitalize">
                          {o.kind.replace("_", " ")}
                        </span>
                        <span
                          className={cn(
                            "ml-auto rounded-md px-2 py-0.5 font-medium capitalize",
                            o.severity === "blocker"
                              ? "bg-critical-bg text-critical"
                              : o.severity === "warning"
                                ? "bg-attention-bg text-attention"
                                : "bg-muted",
                          )}
                        >
                          {o.severity}
                        </span>
                      </span>
                      <span className="block font-semibold">{o.title}</span>
                      <span className="block text-xs text-muted-foreground">
                        {o.evidence}
                      </span>
                      <span className="block border-t pt-2 text-[13px] leading-5">
                        {o.assumption}
                      </span>
                    </span>
                  </label>
                )
              })}
            </section>
            <section
              className="min-w-0 space-y-3"
              aria-label="Readiness comparison"
              aria-live="polite"
              aria-busy={result.isFetching}
            >
              <div className="flex flex-wrap items-baseline justify-between gap-1">
                <h2 className="text-lg font-bold">Readiness comparison</h2>
                <span className="text-xs text-muted-foreground">
                  {sim.before.policy_version} ·{" "}
                  {new Date(sim.before.evaluated_at).toLocaleTimeString()}
                </span>
              </div>
              {result.isPlaceholderData ? (
                <p role="status" className="rounded-xl border p-5">
                  Evaluating the selected assumptions…
                </p>
              ) : (
                <>
                  <div className="flex items-stretch gap-2 sm:gap-3">
                    <State value={sim.before} />
                    <ArrowRight
                      className="hidden size-5 shrink-0 self-center text-muted-foreground sm:block"
                      aria-hidden
                    />
                    <State projected value={sim.after} />
                  </div>
                  <div className="rounded-xl border bg-card p-4">
                    <div className="flex items-start gap-2">
                      <ShieldCheck
                        aria-hidden
                        className="mt-0.5 size-5 shrink-0 text-teal-700 dark:text-teal-300"
                      />
                      <p className="leading-5">{sim.explanation}</p>
                    </div>
                    <h3 className="mt-4 border-t pt-3 font-semibold">
                      Remaining blockers and warnings
                    </h3>
                    {findings.length ? (
                      <ul className="divide-y">
                        {findings.map((f) => (
                          <Finding
                            key={f.record_type + f.record_id}
                            item={f}
                            added={sim.introduced.some(
                              (i) =>
                                i.record_id === f.record_id &&
                                i.record_type === f.record_type,
                            )}
                          />
                        ))}
                      </ul>
                    ) : (
                      <p className="mt-2 flex items-center gap-2 text-muted-foreground">
                        {sim.after.state === "ready" && (
                          <CheckCircle2 className="size-4 text-ready" />
                        )}
                        {sim.after.state === "ready"
                          ? "None under these assumptions. This is not clearance to operate."
                          : sim.after.explanation}
                      </p>
                    )}
                    {sim.cleared.length > 0 && (
                      <div className="mt-3 border-t pt-3">
                        <h3 className="font-semibold">Would clear</h3>
                        <ul>
                          {sim.cleared.map((f) => (
                            <li
                              key={f.record_type + f.record_id}
                              className="mt-2 flex items-start gap-2 text-[13px]"
                            >
                              <Check className="size-4 shrink-0 text-ready" />
                              {f.title}
                            </li>
                          ))}
                        </ul>
                      </div>
                    )}
                  </div>
                </>
              )}
            </section>
          </div>
        )}
        <details className="group rounded-xl border bg-card p-4">
          <summary className="flex cursor-pointer list-none flex-wrap items-center gap-3 focus-visible:outline-primary">
            <Network className="size-5 text-teal-800 dark:text-teal-200" />
            <span className="flex-1 basis-52">
              <strong className="block text-base">Connected equipment</strong>
              <span className="text-xs text-muted-foreground">
                Recorded links stay unchanged in a simulation.
              </span>
            </span>
            <span className="flex flex-wrap gap-3 text-xs">
              {[
                [direct, "Direct"],
                [graph.downstream.steps.length - direct, "Indirect"],
                [graph.upstream.steps.length, "Upstream"],
              ].map(([n, label]) => (
                <span key={label} className="flex items-center gap-1.5">
                  <strong className="font-mono text-lg">{n}</strong>
                  {label}
                </span>
              ))}
            </span>
            <span className="flex items-center gap-1 font-semibold text-teal-800 dark:text-teal-200">
              View paths
              <ChevronDown className="size-4 group-open:rotate-180" />
            </span>
          </summary>
          <div className="mt-4 space-y-4 border-t pt-4">
            <p>
              <strong>{asset.name}</strong> · Arrows follow recorded services
              from supplier to receiver. Exposure does not establish failure or
              recovery. Exploring another asset resets the simulation.
            </p>
            {children}
          </div>
        </details>
      </div>
    </div>
  )
}
