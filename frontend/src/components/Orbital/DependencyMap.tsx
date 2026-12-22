import {
  ArrowRight,
  Bolt,
  Droplets,
  Fan,
  Network,
  Settings2,
  Snowflake,
  Workflow,
} from "lucide-react"
import { useId } from "react"
import type { DependencyPublic, Equipment, Step } from "@/client"
import { cn } from "@/lib/utils"

const icons = {
  Power: Bolt,
  Cooling: Snowflake,
  Air: Fan,
  Water: Droplets,
  Control: Workflow,
  Mechanical: Settings2,
  Other: Network,
}
const width = 178,
  gap = 60,
  row = 120

export function DependencyMap({
  root,
  steps,
  assets,
  edges,
  extra,
  up,
  selected,
  choose,
  path,
}: {
  root: Equipment
  steps: Step[]
  assets: Map<string, Equipment>
  edges: Map<string, DependencyPublic>
  extra: DependencyPublic[]
  up: boolean
  selected: string
  choose: (id: string) => void
  path: DependencyPublic[]
}) {
  const marker = useId()
  const columns: Step[][] = [[]]
  for (const step of steps) {
    columns[step.distance] ??= []
    columns[step.distance].push(step)
  }
  const rows = columns.reduce((n, col) => Math.max(n, col.length), 2)
  const height = rows * row + 52
  const positions = new Map<
    string,
    { x: number; y: number; edge?: DependencyPublic }
  >()
  const x = (i: number) =>
    24 + (up ? columns.length - 1 - i : i) * (width + gap)
  positions.set(root.id, { x: x(0), y: height / 2 + 12 })
  columns.forEach((col, d) => {
    col.forEach((s, i) => {
      positions.set(s.asset_id, {
        x: x(d),
        y: 42 + ((i + 0.5) * (height - 52)) / col.length,
        edge: edges.get(s.edge_id),
      })
    })
  })
  const active = new Set(path.map((e) => e.id))
  return (
    <section
      className="overflow-auto max-h-[46vh] rounded-xl border bg-muted/30"
      aria-label="Dependency map"
      ref={(el) => {
        if (el && up && el.dataset.focus !== root.id) {
          el.scrollLeft = el.scrollWidth
          el.dataset.focus = root.id
        }
      }}
    >
      <div
        className="relative mx-auto"
        style={{
          width: columns.length * (width + gap) - gap + 48,
          height,
          backgroundImage:
            "radial-gradient(circle at 50% 50%, color-mix(in srgb,var(--titanium-teal) 9%,transparent),transparent 70%),radial-gradient(color-mix(in srgb,currentColor 12%,transparent) 0.9px,transparent 1px)",
          backgroundSize: "100% 100%,16px 16px",
        }}
      >
        {columns.map((col, d) => (
          <div
            key={col[0]?.asset_id ?? root.id}
            style={{ left: x(d), width }}
            className="absolute top-4 text-center text-[11px] font-semibold tracking-wider uppercase text-muted-foreground"
          >
            {d === 0 ? "Focus" : d === 1 ? "Direct" : `Indirect · ${d} links`}
          </div>
        ))}
        <svg
          aria-hidden="true"
          className="absolute inset-0 size-full text-teal-700 dark:text-teal-300"
        >
          <defs>
            <marker
              id={marker}
              viewBox="0 0 10 10"
              refX="9"
              refY="5"
              markerWidth="5"
              markerHeight="5"
              orient="auto"
            >
              <path d="M0 0L10 5L0 10Z" fill="currentColor" />
            </marker>
          </defs>
          {extra.map((e) => {
            const a = positions.get(e.source_id)!,
              b = positions.get(e.target_id)!
            // Route returns around the columns, never through an equipment label.
            const left = a.x === b.x && a.y > b.y
            const start = a.x + (left || a.x > b.x ? 0 : width)
            const end = b.x + (left || a.x < b.x ? 0 : width)
            const side = left ? -1 : 1
            const adjacent = a.x === b.x && Math.abs(a.y - b.y) < 2 * row
            const d = adjacent
              ? `M${a.x + width / 2} ${a.y + side * 50} V${b.y - side * 52}`
              : a.x === b.x
                ? `M${start} ${a.y} h${side * 17} V${b.y} H${end + side * 2}`
                : a.x > b.x
                  ? `M${start} ${a.y - 24} h-19 V34 H${end + 19} V${b.y - 24} H${end + 2}`
                  : `M${start} ${a.y} C${start + 30} ${a.y} ${end - 30} ${b.y} ${end - 3} ${b.y}`
            return (
              <path
                key={e.id}
                d={d}
                fill="none"
                stroke="currentColor"
                strokeDasharray={adjacent ? "3 2" : "4 4"}
                strokeWidth="1.6"
                markerEnd={`url(#${marker})`}
              />
            )
          })}
          {steps.map((s) => {
            const e = edges.get(s.edge_id)!
            const a = positions.get(e.source_id)!,
              b = positions.get(e.target_id)!
            const mid = a.x + width + gap / 2
            const d = `M${a.x + width} ${a.y} C${mid} ${a.y} ${mid} ${b.y} ${b.x - 4} ${b.y}`
            return (
              <g key={e.id} opacity={active.has(e.id) ? 1 : 0.6}>
                {active.has(e.id) && (
                  <path
                    d={d}
                    fill="none"
                    stroke="currentColor"
                    opacity=".14"
                    strokeWidth="9"
                  />
                )}
                <path
                  d={d}
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  markerEnd={`url(#${marker})`}
                />
              </g>
            )
          })}
        </svg>
        {[...positions].map(([id, p]) => {
          const a = assets.get(id)!,
            Icon = p.edge ? icons[p.edge.kind] : Network
          const content = (
            <>
              <span className="flex items-center gap-1.5 font-mono text-xs font-medium text-teal-800 dark:text-teal-200">
                <Icon size={16} />
                <span className="truncate">{a.asset_code}</span>
              </span>
              <span className="line-clamp-2 text-sm font-semibold leading-tight">
                {a.name}
              </span>
              {p.edge && (
                <span className="flex items-center gap-1 text-xs text-muted-foreground">
                  <ArrowRight size={13} />
                  {p.edge.kind}
                </span>
              )}
            </>
          )
          const style = { left: p.x, top: p.y - 50, width }
          const base =
            "absolute flex h-[100px] flex-col justify-center gap-1.5 rounded-xl border bg-card px-3 text-left shadow-md"
          return id === root.id ? (
            <div
              key={id}
              style={{
                ...style,
                background:
                  "linear-gradient(var(--card),var(--card)) padding-box,var(--ao-liquid-titanium) border-box",
              }}
              className={cn(
                base,
                "border-2 border-transparent ring-4 ring-teal-500/15",
              )}
            >
              {content}
            </div>
          ) : (
            <button
              key={id}
              type="button"
              title={a.name}
              aria-pressed={selected === id}
              onClick={() => choose(id)}
              style={style}
              className={cn(
                base,
                "hover:border-primary focus-visible:outline-2 focus-visible:outline-primary",
                selected === id &&
                  "border-teal-600 ring-4 ring-teal-500/20 dark:border-teal-300",
              )}
            >
              {content}
            </button>
          )
        })}
      </div>
    </section>
  )
}
