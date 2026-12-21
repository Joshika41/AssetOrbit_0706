import { Link } from "@tanstack/react-router"
import {
  Box,
  ChevronRight,
  Layers3,
  Minus,
  Plus,
  RotateCcw,
  RotateCw,
  ScanLine,
  Wrench,
} from "lucide-react"
import { useReducedMotion } from "motion/react"
import { useMemo, useState } from "react"
import { Button } from "@/components/ui/button"
import { anatomyFor } from "./geometry"
import { SceneCanvas, type View } from "./SceneCanvas"

export default function AnatomyExplorer({
  name,
  assetCode,
}: {
  name: string
  assetCode: string
}) {
  const scene = useMemo(() => anatomyFor(name), [name])
  const reduced = Boolean(useReducedMotion())
  const initial: View = {
    yaw: scene?.yaw ?? 0,
    pitch: scene?.pitch ?? 0.3,
    zoom: 1,
    explosion: 0,
  }
  const [view, setView] = useState(initial)
  const [selected, setSelected] = useState<string>()
  const [unavailable, setUnavailable] = useState(false)
  if (!scene)
    return (
      <section className="rounded-xl border bg-card p-6">
        <h3 className="font-semibold">Anatomy unavailable</h3>
        <p className="mt-2 text-sm text-muted-foreground">
          A representative 3D model is not available for this equipment type.
          Refer to recorded specifications and asset documentation.
        </p>
      </section>
    )
  const current = scene.parts.find((p) => p.id === selected)
  return (
    <section
      className="ao-anatomy overflow-hidden rounded-xl border border-border bg-card"
      aria-label="Equipment anatomy explorer"
    >
      <div className="flex flex-wrap justify-between gap-3 border-b border-border p-4 sm:p-5">
        <div>
          <h3 className="text-xl font-bold">Machine Anatomy</h3>
          <p className="mt-1 text-sm text-muted-foreground">
            {scene.title} · {assetCode}
          </p>
        </div>
        <span className="self-start rounded-full border border-border bg-muted px-3 py-1 text-xs font-medium">
          Illustrative 3D model
        </span>
      </div>
      <div className="grid xl:grid-cols-[minmax(0,1fr)_290px]">
        <div className="min-w-0">
          <div className="ao-3d-stage relative overflow-hidden">
            <div className="ao-3d-grid" aria-hidden="true" />
            <div className="absolute left-4 top-4 z-10 flex items-center gap-2 text-xs font-medium text-slate-300">
              <span className="size-2 rounded-full bg-teal-300" />
              {view.explosion > 0.02 ? "Exploded view" : "Assembled view"}
            </div>
            <div className="absolute right-4 top-4 z-10 rounded border border-white/15 bg-black/20 px-2 py-1 font-mono text-[11px] text-slate-300">
              {scene.parts.length} assemblies
            </div>
            {!unavailable && (
              <SceneCanvas
                scene={scene}
                view={view}
                selected={selected}
                onViewChange={setView}
                onSelect={setSelected}
                reduced={reduced}
                onUnavailable={() => setUnavailable(true)}
                className="absolute inset-0 h-full w-full"
              />
            )}
            {unavailable && (
              <div className="absolute inset-0 grid place-content-center px-8 text-center text-slate-200">
                <Box className="mx-auto mb-3 size-10 text-slate-400" />
                <p>3D rendering is unavailable on this device.</p>
                <p className="mt-2 text-sm text-slate-400">
                  Explore the assembly descriptions on the right.
                </p>
              </div>
            )}
            <div className="pointer-events-none absolute bottom-4 left-4 right-4 flex justify-between text-[11px] text-slate-400">
              <span>Drag to rotate · Select a component</span>
              <span className="hidden sm:inline">Not to scale</span>
            </div>
          </div>
          <div className="space-y-4 border-b border-border p-4 xl:border-b-0">
            <div className="flex flex-wrap items-center gap-2">
              <Button
                size="sm"
                variant={view.explosion === 0 ? "default" : "outline"}
                onClick={() => setView((v) => ({ ...v, explosion: 0 }))}
              >
                <Box className="size-4" />
                Assemble
              </Button>
              <Button
                size="sm"
                variant={view.explosion === 1 ? "default" : "outline"}
                onClick={() =>
                  setView((v) => ({
                    ...v,
                    explosion: 1,
                    zoom: Math.min(v.zoom, 1),
                  }))
                }
              >
                <Layers3 className="size-4" />
                Explode
              </Button>
              <div className="ml-auto flex gap-1">
                <Button
                  size="icon"
                  variant="outline"
                  aria-label="Rotate left"
                  onClick={() => setView((v) => ({ ...v, yaw: v.yaw - 0.45 }))}
                >
                  <RotateCcw className="size-4" />
                </Button>
                <Button
                  size="icon"
                  variant="outline"
                  aria-label="Rotate right"
                  onClick={() => setView((v) => ({ ...v, yaw: v.yaw + 0.45 }))}
                >
                  <RotateCw className="size-4" />
                </Button>
                <Button
                  size="icon"
                  variant="outline"
                  aria-label="Zoom out"
                  onClick={() =>
                    setView((v) => ({
                      ...v,
                      zoom: Math.max(0.65, v.zoom - 0.12),
                    }))
                  }
                >
                  <Minus className="size-4" />
                </Button>
                <Button
                  size="icon"
                  variant="outline"
                  aria-label="Zoom in"
                  onClick={() =>
                    setView((v) => ({
                      ...v,
                      zoom: Math.min(1.6, v.zoom + 0.12),
                    }))
                  }
                >
                  <Plus className="size-4" />
                </Button>
                <Button
                  size="icon"
                  variant="outline"
                  aria-label="Reset view"
                  onClick={() => {
                    setView(initial)
                    setSelected(undefined)
                  }}
                >
                  <ScanLine className="size-4" />
                </Button>
              </div>
            </div>
            <label className="flex items-center gap-4 text-xs font-medium text-muted-foreground">
              <span>Separation</span>
              <input
                type="range"
                min="0"
                max="100"
                value={Math.round(view.explosion * 100)}
                onChange={(e) =>
                  setView((v) => ({
                    ...v,
                    explosion: Number(e.target.value) / 100,
                  }))
                }
                className="min-w-0 flex-1 accent-primary"
                aria-label="Assembly separation"
              />
              <span className="w-9 text-right tabular-nums">
                {Math.round(view.explosion * 100)}%
              </span>
            </label>
          </div>
        </div>
        <aside className="flex min-w-0 flex-col border-border xl:border-l">
          <div className="flex items-center justify-between px-4 pt-4">
            <h4 className="font-semibold">Assemblies</h4>
            <button
              type="button"
              className="text-xs text-primary hover:underline"
              onClick={() => setSelected(undefined)}
            >
              Clear selection
            </button>
          </div>
          <div className="grid gap-1 p-3 sm:grid-cols-2 xl:grid-cols-1">
            {scene.parts.map((part, i) => (
              <button
                key={part.id}
                aria-pressed={selected === part.id}
                type="button"
                onClick={() => setSelected(part.id)}
                className={
                  "flex items-center gap-3 rounded-lg border p-3 text-left text-sm transition-colors " +
                  (selected === part.id
                    ? "border-primary/60 bg-primary/10 text-foreground"
                    : "border-transparent hover:bg-muted")
                }
              >
                <span className="font-mono text-xs text-muted-foreground">
                  {String(i + 1).padStart(2, "0")}
                </span>
                <span className="flex-1 font-medium">{part.title}</span>
                <ChevronRight className="size-4 text-muted-foreground" />
              </button>
            ))}
          </div>
          <div className="mx-4 mb-4 mt-auto rounded-lg border border-border bg-muted/40 p-4">
            <h4 className="text-sm font-semibold">
              {current?.title ?? "Explore the equipment"}
            </h4>
            <p className="mt-2 text-xs leading-relaxed text-muted-foreground">
              {current?.detail ??
                "Select an assembly in the viewer or the list. The model is a generic educational representation, not a verified manufacturer drawing."}
            </p>
            <Button asChild variant="ghost" size="sm" className="mt-2 -ml-2">
              <Link to="/maintenance">
                <Wrench className="size-4" />
                Maintenance workspace
              </Link>
            </Button>
            <p className="mt-1 text-[11px] leading-relaxed text-muted-foreground">
              Component-level condition is not recorded. No live telemetry or
              service guidance is implied.
            </p>
          </div>
        </aside>
      </div>
    </section>
  )
}
