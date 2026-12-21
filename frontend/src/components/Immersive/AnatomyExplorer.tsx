import { Link } from "@tanstack/react-router"
import {
  Box,
  ChevronRight,
  Layers3,
  Minus,
  Plus,
  ScanLine,
  Wrench,
} from "lucide-react"
import { useReducedMotion } from "motion/react"
import { useMemo, useState } from "react"
import { Button } from "@/components/ui/button"
import { cn } from "@/lib/utils"
import { CNC_ASSEMBLIES, CncAnatomyDiagram } from "./CncAnatomyDiagram"
import {
  PUMP_ASSEMBLIES,
  PumpAnatomyDiagram,
  SEM_ASSEMBLIES,
  SemAnatomyDiagram,
} from "./LayeredAnatomyDiagrams"

type AnatomyKind = "cnc" | "sem" | "pump" | null

function detectAnatomyKind(name: string, assetCode: string): AnatomyKind {
  const combined = `${name} ${assetCode}`
  if (/cnc|machining|milling|lathe|turning/i.test(combined)) return "cnc"
  if (/microscope|electron|\bsem\b|edu-lab-001/i.test(combined)) return "sem"
  if (/pump|centrifugal/i.test(combined)) return "pump"
  return null
}

const ANATOMY_META = {
  cnc: {
    title: "Vertical CNC Machining Center",
    assemblies: CNC_ASSEMBLIES,
    defaultPart: "spindle",
  },
  sem: {
    title: "Scanning Electron Microscope (SEM)",
    assemblies: SEM_ASSEMBLIES,
    defaultPart: "column",
  },
  pump: {
    title: "Centrifugal Pump & Drive Motor",
    assemblies: PUMP_ASSEMBLIES,
    defaultPart: "casing",
  },
} as const

export default function AnatomyExplorer({
  name,
  assetCode,
}: {
  name: string
  assetCode: string
}) {
  const kind = useMemo(
    () => detectAnatomyKind(name, assetCode),
    [name, assetCode],
  )
  const meta = kind ? ANATOMY_META[kind] : null
  const reduced = Boolean(useReducedMotion())

  const [explosion, setExplosion] = useState(0)
  const [zoom, setZoom] = useState(1)
  const [selected, setSelected] = useState<string | undefined>(
    meta?.defaultPart,
  )

  if (!kind || !meta) {
    return (
      <section className="flex flex-col items-start gap-2 rounded-xl border border-border bg-card p-5">
        <h3 className="text-sm font-semibold text-foreground">
          Layered anatomy not yet mapped
        </h3>
        <p className="max-w-[60ch] text-xs leading-relaxed text-muted-foreground">
          No generic layered illustration is assigned to{" "}
          <span className="orbital-mono text-foreground">{assetCode}</span>. Use
          the Identity &amp; Specs tab to view the recorded photo, category
          illustration, and specifications.
        </p>
      </section>
    )
  }

  const current = meta.assemblies.find((p) => p.id === selected)

  return (
    <section
      className="ao-anatomy min-w-0 max-w-full overflow-hidden rounded-xl border border-border bg-card"
      aria-label="Equipment anatomy explorer"
    >
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border p-4 sm:p-5">
        <div className="min-w-0">
          <h3
            className="text-lg font-bold tracking-[-0.02em] text-foreground"
            style={{ fontFamily: "var(--font-display)" }}
          >
            Machine Anatomy
          </h3>
          <p className="mt-0.5 truncate text-xs text-muted-foreground">
            {meta.title} ·{" "}
            <span className="orbital-mono text-foreground">{assetCode}</span>
          </p>
        </div>
        <span className="shrink-0 rounded-full border border-border bg-muted px-3 py-1 text-[11px] font-medium text-foreground">
          Interactive 2.5D illustration · Not to scale
        </span>
      </div>

      <div className="grid min-w-0 xl:grid-cols-[minmax(0,1fr)_290px]">
        {/* Stage + Controls */}
        <div className="min-w-0">
          <div className="ao-3d-stage relative overflow-hidden">
            <div className="ao-3d-grid" aria-hidden="true" />
            <div className="absolute left-4 top-4 z-10 flex items-center gap-2 rounded-md border border-white/10 bg-[#0B1425]/75 px-2.5 py-1 text-xs font-medium text-slate-200 backdrop-blur-sm">
              <span
                className={cn(
                  "size-2 rounded-full",
                  explosion > 0.05 ? "bg-teal-300" : "bg-indigo-300",
                )}
              />
              {explosion === 0
                ? "Assembled view"
                : explosion >= 0.95
                  ? "Exploded view"
                  : `Separated (${Math.round(explosion * 100)}%)`}
            </div>
            <div className="absolute right-4 top-4 z-10 rounded-md border border-white/10 bg-[#0B1425]/75 px-2.5 py-1 font-mono text-[11px] text-slate-300">
              {meta.assemblies.length} assemblies
            </div>

            <div className="absolute inset-0 flex items-center justify-center p-2 sm:p-4">
              {kind === "cnc" ? (
                <CncAnatomyDiagram
                  explosion={explosion}
                  zoom={zoom}
                  selected={selected}
                  onSelect={setSelected}
                  reduced={reduced}
                />
              ) : kind === "sem" ? (
                <SemAnatomyDiagram
                  explosion={explosion}
                  zoom={zoom}
                  selected={selected}
                  onSelect={setSelected}
                  reduced={reduced}
                />
              ) : (
                <PumpAnatomyDiagram
                  explosion={explosion}
                  zoom={zoom}
                  selected={selected}
                  onSelect={setSelected}
                  reduced={reduced}
                />
              )}
            </div>

            <div className="pointer-events-none absolute bottom-3 left-4 right-4 flex justify-between text-[11px] text-slate-400">
              <span>Click or tab an assembly to highlight</span>
              <span className="hidden sm:inline">
                Generic layered illustration · No OEM CAD implied
              </span>
            </div>
          </div>

          {/* Controls */}
          <div className="space-y-3 border-b border-border p-4 xl:border-b-0">
            <div className="flex flex-wrap items-center gap-2">
              <Button
                size="sm"
                variant={explosion === 0 ? "default" : "outline"}
                onClick={() => setExplosion(0)}
              >
                <Box className="size-4" />
                Assemble
              </Button>
              <Button
                size="sm"
                variant={
                  explosion > 0.4 && explosion < 0.6 ? "default" : "outline"
                }
                onClick={() => setExplosion(0.5)}
              >
                50% Mid
              </Button>
              <Button
                size="sm"
                variant={explosion === 1 ? "default" : "outline"}
                onClick={() => setExplosion(1)}
              >
                <Layers3 className="size-4" />
                Explode
              </Button>
              <div className="ml-auto flex gap-1">
                <Button
                  size="icon"
                  variant="outline"
                  aria-label="Zoom out"
                  onClick={() => setZoom((z) => Math.max(0.8, z - 0.12))}
                >
                  <Minus className="size-4" />
                </Button>
                <Button
                  size="icon"
                  variant="outline"
                  aria-label="Zoom in"
                  onClick={() => setZoom((z) => Math.min(1.4, z + 0.12))}
                >
                  <Plus className="size-4" />
                </Button>
                <Button
                  size="icon"
                  variant="outline"
                  aria-label="Reset view"
                  onClick={() => {
                    setExplosion(0)
                    setZoom(1)
                    setSelected(meta.defaultPart)
                  }}
                >
                  <ScanLine className="size-4" />
                </Button>
              </div>
            </div>

            <label className="flex items-center gap-3 text-xs font-medium text-muted-foreground">
              <span>Separation</span>
              <input
                type="range"
                min="0"
                max="100"
                value={Math.round(explosion * 100)}
                onChange={(e) => setExplosion(Number(e.target.value) / 100)}
                className="min-w-0 flex-1 accent-primary"
                aria-label="Assembly separation"
              />
              <span className="w-10 text-right tabular-nums text-foreground">
                {Math.round(explosion * 100)}%
              </span>
            </label>
          </div>
        </div>

        {/* Right assemblies list + detail */}
        <aside className="flex min-w-0 flex-col border-border xl:border-l">
          <div className="flex items-center justify-between px-4 pt-4">
            <h4 className="text-sm font-semibold text-foreground">
              Assemblies
            </h4>
            <button
              type="button"
              className="text-xs font-medium text-primary hover:underline"
              onClick={() => setSelected(undefined)}
            >
              Clear
            </button>
          </div>
          <div className="grid gap-1 p-3 sm:grid-cols-2 xl:grid-cols-1">
            {meta.assemblies.map((part) => (
              <button
                key={part.id}
                aria-pressed={selected === part.id}
                type="button"
                onClick={() => setSelected(part.id)}
                className={cn(
                  "flex min-w-0 items-center gap-2.5 rounded-lg border px-3 py-2.5 text-left text-xs transition-colors",
                  selected === part.id
                    ? "border-primary/60 bg-primary/10 font-semibold text-foreground"
                    : "border-transparent text-foreground hover:bg-muted",
                )}
              >
                <span className="orbital-mono shrink-0 text-[11px] text-muted-foreground">
                  {part.number}
                </span>
                <span className="min-w-0 flex-1 truncate">{part.title}</span>
                <ChevronRight className="size-3.5 shrink-0 text-muted-foreground" />
              </button>
            ))}
          </div>

          <div className="mx-3 mb-3 mt-auto rounded-lg border border-border bg-muted/35 p-3.5">
            <h4 className="text-xs font-semibold text-foreground">
              {current?.title ?? "Explore the equipment"}
            </h4>
            <p className="mt-1.5 text-xs leading-relaxed text-muted-foreground">
              {current?.detail ??
                "Select an assembly on the illustration or list. Generic educational representation — not a verified manufacturer drawing."}
            </p>
            <Button
              asChild
              variant="ghost"
              size="sm"
              className="mt-2 -ml-2 h-7 text-xs"
            >
              <Link to="/maintenance">
                <Wrench className="size-3.5" />
                Maintenance workspace
              </Link>
            </Button>
          </div>
        </aside>
      </div>
    </section>
  )
}
