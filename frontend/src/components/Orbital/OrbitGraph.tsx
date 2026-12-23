import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { Link } from "@tanstack/react-router"
import { isAxiosError } from "axios"
import { List, Network, Plus, Route, SlidersHorizontal } from "lucide-react"
import { useState } from "react"
import {
  type DependencyInput,
  type DependencyPublic,
  type Equipment,
  type Graph,
  OrbitgraphService,
} from "@/client"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog"
import { useOrganization } from "@/contexts/OrganizationContext"
import { DependencyMap } from "./DependencyMap"
import { OrbitSim } from "./OrbitSim"

const control =
  "block w-full min-w-0 rounded-md border border-input bg-card px-3 py-2 text-sm text-foreground focus-visible:outline-2 focus-visible:outline-primary"
const kinds: DependencyInput["kind"][] = [
  "Power",
  "Cooling",
  "Air",
  "Water",
  "Control",
  "Mechanical",
  "Other",
]
const activeButton =
  "dark:bg-teal-300 dark:text-slate-950 dark:hover:bg-teal-200"

export function OrbitGraph({
  assetId,
  compact = false,
  simulation = false,
  intervention,
  label,
}: {
  assetId?: string
  compact?: boolean
  simulation?: boolean
  intervention?: string
  label?: string
}) {
  const { activeOrg } = useOrganization()
  const [open, setOpen] = useState(false)
  const [sim, setSim] = useState(simulation)
  const Icon = simulation ? SlidersHorizontal : Network
  if (!activeOrg) return null
  return (
    <Dialog
      open={open}
      onOpenChange={(value) => {
        setOpen(value)
        if (value) setSim(simulation)
      }}
    >
      <DialogTrigger asChild>
        <Button
          size="sm"
          variant="outline"
          className={compact ? "h-8 px-2 text-xs" : ""}
        >
          <Icon className="text-teal-700 dark:text-teal-300" />
          {label ?? (simulation ? "OrbitSim" : "OrbitGraph")}
        </Button>
      </DialogTrigger>
      <DialogContent
        className={
          sim
            ? "grid-rows-[auto_minmax(0,1fr)] h-[94dvh] min-w-0 gap-0 overflow-hidden p-0 sm:max-w-[min(1200px,96vw)]"
            : "max-h-[94dvh] min-w-0 overflow-y-auto p-4 sm:max-w-[min(1140px,95vw)] sm:p-6"
        }
      >
        {sim ? (
          <DialogHeader className="flex flex-wrap items-start gap-2 border-b bg-card py-3 pl-5 pr-12 text-left sm:flex-row sm:items-center sm:gap-5">
            <DialogTitle className="flex items-center gap-2 font-bold text-xl">
              <SlidersHorizontal className="text-teal-700 dark:text-teal-300" />
              OrbitSim
            </DialogTitle>
            <DialogDescription className="rounded-md bg-teal-100 px-3 py-1.5 text-left text-xs font-semibold text-teal-950 dark:bg-teal-300/15 dark:text-teal-200">
              Simulation mode — no actual records are changed.
            </DialogDescription>
          </DialogHeader>
        ) : (
          <DialogHeader className="pr-7 text-left">
            <DialogTitle className="flex items-center gap-2 text-xl">
              <Network className="text-teal-700 dark:text-teal-300" />{" "}
              OrbitGraph
            </DialogTitle>
            <DialogDescription>
              Arrows point from supporting equipment to the asset it serves.
              Exposure is a possibility, not a failure diagnosis or a readiness
              rating.
            </DialogDescription>
          </DialogHeader>
        )}
        {open && (
          <Workspace
            key={activeOrg.id}
            org={activeOrg.id}
            initial={assetId}
            intervention={intervention}
            sim={sim}
            setSim={setSim}
            close={() => setOpen(false)}
          />
        )}
      </DialogContent>
    </Dialog>
  )
}

function Workspace({
  org,
  initial,
  intervention,
  sim,
  setSim,
  close,
}: {
  org: string
  initial?: string
  intervention?: string
  sim: boolean
  setSim: (value: boolean) => void
  close: () => void
}) {
  const [focus, setFocus] = useState(initial)
  const [selected, choose] = useState("")
  const [list, setList] = useState(() => window.innerWidth < 700)
  const [up, setUp] = useState(false)
  const graph = useQuery({
    queryKey: ["org", org, "orbitgraph", focus],
    queryFn: async () =>
      (
        await OrbitgraphService.readGraph({
          path: { org_id: org },
          query: { asset_id: focus },
        })
      ).data,
    staleTime: 0,
    gcTime: 0,
    retry: false,
  })
  if (graph.isError)
    return (
      <div role="alert">
        Could not load dependencies.{" "}
        <Button variant="outline" onClick={() => graph.refetch()}>
          Retry
        </Button>
      </div>
    )
  if (!graph.data) return <p role="status">Loading dependencies…</p>
  const data = graph.data
  if (!data.focus_id) return <p>No assets are available in your scope.</p>
  const focusAsset = (id: string) => {
    choose("")
    setFocus(id)
  }
  const explorer = (
    <Explorer
      key={data.focus_id}
      {...{ org, data, up, setUp, list, setList, close, selected, choose }}
      focus={focusAsset}
      simulate={sim ? undefined : () => setSim(true)}
    />
  )
  if (!sim) return explorer
  return (
    <OrbitSim
      key={data.focus_id}
      org={org}
      assetId={data.focus_id}
      intervention={initial === data.focus_id ? intervention : undefined}
      graph={data}
      focus={focusAsset}
      exit={() => setSim(false)}
    >
      {explorer}
    </OrbitSim>
  )
}

function Explorer({
  simulate,
  selected,
  choose,
  org,
  data,
  up,
  setUp,
  list,
  setList,
  focus,
  close,
}: {
  simulate?: () => void
  org: string
  data: Graph
  selected: string
  choose: (id: string) => void
  up: boolean
  setUp: (v: boolean) => void
  list: boolean
  setList: (v: boolean) => void
  focus: (id: string) => void
  close: () => void
}) {
  const { canManageStructure: manager } = useOrganization()
  const canManageStructure = manager && !!simulate
  const [edit, setEdit] = useState<DependencyPublic | "new" | null>(null)
  const [remove, setRemove] = useState(false)
  const assets = new Map(data.assets.map((a) => [a.id, a]))
  const edges = new Map(data.edges.map((e) => [e.id, e]))
  const root = assets.get(data.focus_id!)!
  const reach = up ? data.upstream : data.downstream
  const steps = new Map(reach.steps.map((s) => [s.asset_id, s]))
  const inView = (id: string) => id === root.id || steps.has(id)
  const tree = new Set(reach.steps.map((s) => s.edge_id))
  const extra = data.edges.filter(
    (e) => !tree.has(e.id) && inView(e.source_id) && inView(e.target_id),
  )
  const target = steps.get(selected) ?? reach.steps[reach.steps.length - 1]
  const path: DependencyPublic[] = []
  let cursor: Graph["upstream"]["steps"][number] | undefined = target
  while (cursor && path.length < steps.size) {
    const e = edges.get(cursor.edge_id)!
    path.push(e)
    cursor = steps.get(up ? e.target_id : e.source_id)
  }
  if (!up) path.reverse()
  const direct = reach.steps.filter((s) => s.distance === 1).length
  const switchTo = (v: boolean) => {
    setUp(v)
    choose("")
  }
  const selectedAsset = target && assets.get(target.asset_id)
  return (
    <div className="min-w-0 space-y-4">
      {simulate && (
        <div className="flex flex-wrap items-end gap-3">
          <label className="min-w-0 flex-1 basis-64 text-xs font-medium">
            Explore equipment
            <select
              className={`${control} mt-1`}
              value={root.id}
              onChange={(e) => focus(e.target.value)}
            >
              {data.assets.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.asset_code} · {a.name}
                </option>
              ))}
            </select>
          </label>
          <Button variant="outline" size="sm" asChild>
            <Link
              to="/assets/$assetId"
              params={{ assetId: root.id }}
              onClick={close}
            >
              Open passport
            </Link>
          </Button>
          <Button variant="outline" size="sm" onClick={simulate}>
            <SlidersHorizontal />
            OrbitSim
          </Button>
          {canManageStructure && (
            <Button
              size="sm"
              className={activeButton}
              disabled={data.assets.length < 2}
              onClick={() => setEdit("new")}
            >
              <Plus />
              Add relationship
            </Button>
          )}
        </div>
      )}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap gap-1 rounded-lg bg-muted p-1">
          {[false, true].map((v) => (
            <Button
              key={String(v)}
              size="sm"
              variant={up === v ? "default" : "ghost"}
              className={up === v ? activeButton : undefined}
              aria-pressed={up === v}
              onClick={() => switchTo(v)}
            >
              {v ? "Upstream" : "Downstream"} ·{" "}
              {(v ? data.upstream : data.downstream).steps.length}
            </Button>
          ))}
        </div>
        <div className="flex gap-1">
          {[false, true].map((v) => (
            <Button
              key={String(v)}
              size="sm"
              variant={list === v ? "secondary" : "ghost"}
              aria-pressed={list === v}
              onClick={() => setList(v)}
            >
              {v ? <List /> : <Network />}
              {v ? "List" : "Map"}
            </Button>
          ))}
        </div>
      </div>
      <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
        <p aria-live="polite">
          <strong>
            {up ? "Supports this asset" : "Potential downstream exposure"}
          </strong>{" "}
          · {direct} direct · {steps.size - direct} indirect
        </p>
        {data.edges.some((e) => e.synthetic) && (
          <span className="rounded-md bg-amber-100 px-2 py-1 text-xs font-medium text-amber-950 dark:bg-amber-950 dark:text-amber-200">
            Includes synthetic demo links
          </span>
        )}
      </div>
      {reach.cycle && (
        <p role="status" className="text-sm">
          Cycle detected. Each reachable asset appears once. Change focus to
          inspect return links.
        </p>
      )}
      {!target ? (
        <p className="rounded-xl border border-dashed p-8 text-center text-sm">
          No {up ? "upstream" : "downstream"} links recorded in your scope.
          Missing records do not establish independence.
        </p>
      ) : (
        <>
          {list ? (
            <ul className="max-h-64 divide-y overflow-auto rounded-lg border">
              {reach.steps.map((s) => {
                const a = assets.get(s.asset_id)!,
                  e = edges.get(s.edge_id)!
                return (
                  <li key={a.id}>
                    <button
                      type="button"
                      onClick={() => choose(a.id)}
                      aria-pressed={a.id === target.asset_id}
                      className="w-full p-3 text-left text-sm [overflow-wrap:anywhere] hover:bg-muted aria-pressed:bg-primary/10"
                    >
                      <strong>
                        {a.asset_code} · {a.name}
                      </strong>
                      <span className="block text-muted-foreground">
                        {s.distance === 1
                          ? "Direct"
                          : `Indirect · ${s.distance} links`}{" "}
                        · {e.kind} · {e.description}{" "}
                        {e.synthetic && "· Synthetic"}
                      </span>
                    </button>
                  </li>
                )
              })}
            </ul>
          ) : (
            <DependencyMap
              key={String(up)}
              root={root}
              assets={assets}
              edges={edges}
              extra={extra}
              steps={reach.steps}
              up={up}
              selected={target.asset_id}
              choose={choose}
              path={path}
            />
          )}
          {extra.length > 0 && (
            <details className="text-sm">
              <summary className="cursor-pointer font-medium">
                {extra.length} additional{" "}
                {extra.length === 1 ? "connection" : "connections"}{" "}
                {list ? "" : "· dashed arrows"}
              </summary>
              <ul className="divide-y">
                {extra.map((e) => (
                  <li
                    key={e.id}
                    className="flex flex-wrap items-center justify-between gap-2 py-2"
                  >
                    <div className="min-w-0 flex-1 basis-64 [overflow-wrap:anywhere]">
                      {assets.get(e.source_id)?.asset_code} →{" "}
                      {assets.get(e.target_id)?.asset_code} · {e.kind}
                      {e.synthetic && " · Synthetic"}
                      <p className="text-muted-foreground">{e.description}</p>
                    </div>
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => {
                        focus(up ? e.target_id : e.source_id)
                        choose(up ? e.source_id : e.target_id)
                      }}
                    >
                      Explore link
                    </Button>
                  </li>
                ))}
              </ul>
            </details>
          )}
          <section className="space-y-2" aria-label="Recorded path">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3
                className="flex min-w-0 items-center gap-2 text-sm font-semibold"
                aria-live="polite"
              >
                <Route size={17} className="shrink-0 text-primary" />
                Shortest path {up ? "from" : "to"} {selectedAsset?.name}
              </h3>
              <Button
                size="sm"
                variant="outline"
                onClick={() => focus(target.asset_id)}
              >
                Explore {selectedAsset?.asset_code}
              </Button>
            </div>
            <ol className="divide-y rounded-lg border bg-card">
              {path.map((e) => (
                <li
                  key={e.id}
                  className="flex flex-wrap items-center gap-2 p-3"
                >
                  <div className="min-w-0 flex-1 basis-64 space-y-1 text-sm [overflow-wrap:anywhere]">
                    <div className="font-medium">
                      <span className="font-mono text-xs">
                        {assets.get(e.source_id)?.asset_code} →{" "}
                        {assets.get(e.target_id)?.asset_code}
                      </span>{" "}
                      · {e.kind}
                      {e.synthetic && " · Synthetic"}
                    </div>
                    <p>{e.description}</p>
                    <p className="text-xs text-muted-foreground">
                      {e.evidence && `Reference · ${e.evidence} · `}Recorded{" "}
                      {new Date(e.created_at).toLocaleDateString()}
                    </p>
                  </div>
                  {canManageStructure && (
                    <div className="flex">
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => setEdit(e)}
                      >
                        Edit
                      </Button>
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => {
                          setEdit(e)
                          setRemove(true)
                        }}
                      >
                        Remove
                      </Button>
                    </div>
                  )}
                </li>
              ))}
            </ol>
          </section>
        </>
      )}
      {edit && (
        <Editor
          org={org}
          existing={edit === "new" ? undefined : edit}
          assets={data.assets}
          root={root}
          up={up}
          remove={remove}
          done={(id, other) => {
            setEdit(null)
            setRemove(false)
            if (id) {
              focus(id)
              choose(other ?? "")
            }
          }}
        />
      )}
    </div>
  )
}

function Editor({
  org,
  existing,
  assets,
  root,
  up,
  remove,
  done,
}: {
  org: string
  existing?: DependencyPublic
  assets: Equipment[]
  root: Equipment
  up: boolean
  remove: boolean
  done: (id?: string, other?: string) => void
}) {
  const cache = useQueryClient()
  const [source, setSource] = useState(
    existing?.source_id ?? (up ? "" : root.id),
  )
  const [target, setTarget] = useState(
    existing?.target_id ?? (up ? root.id : ""),
  )
  const [kind, setKind] = useState<DependencyInput["kind"]>(
    existing?.kind ?? "Power",
  )
  const [reason, setReason] = useState(existing?.description ?? "")
  const [reference, setReference] = useState(existing?.evidence ?? "")
  const save = useMutation({
    mutationFn: async () => {
      const path = { org_id: org, edge_id: existing?.id ?? "" }
      const body = {
        source_id: source,
        target_id: target,
        kind,
        description: reason.trim(),
        evidence: reference.trim() || null,
      }
      if (remove) await OrbitgraphService.removeDependency({ path })
      else if (existing) await OrbitgraphService.editDependency({ path, body })
      else
        await OrbitgraphService.addDependency({ path: { org_id: org }, body })
    },
    onSuccess: async () => {
      await Promise.all(
        ["orbitgraph", "actions"].map((key) =>
          cache.invalidateQueries({ queryKey: ["org", org, key] }),
        ),
      )
      done(
        remove ? root.id : up ? target : source,
        remove ? undefined : up ? source : target,
      )
    },
  })
  const action = remove
    ? "Remove relationship"
    : existing
      ? "Save changes"
      : "Create relationship"
  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open && !save.isPending) done()
      }}
    >
      <DialogContent className="max-h-[90dvh] overflow-auto">
        <DialogHeader>
          <DialogTitle>{action}</DialogTitle>
          <DialogDescription>
            {remove
              ? `Remove the recorded link from ${assets.find((a) => a.id === source)?.name} to ${assets.find((a) => a.id === target)?.name}? Both assets will remain.`
              : "Record the service supplied and the reason the receiving asset depends on it."}
          </DialogDescription>
        </DialogHeader>
        <form
          className="min-w-0 space-y-4 text-sm"
          onSubmit={(e) => {
            e.preventDefault()
            save.mutate()
          }}
        >
          {!remove && (
            <>
              {["Supporting asset", "Receiving asset"].map((label, i) => (
                <label className="block" key={label}>
                  {label}
                  <select
                    className={control}
                    required
                    value={i ? target : source}
                    onChange={(e) =>
                      (i ? setTarget : setSource)(e.target.value)
                    }
                  >
                    <option value="">Choose equipment</option>
                    {assets.map((a) => (
                      <option value={a.id} key={a.id}>
                        {a.asset_code} · {a.name}
                      </option>
                    ))}
                  </select>
                </label>
              ))}
              {source && source === target && (
                <p role="alert">Choose two different assets.</p>
              )}
              <label className="block">
                Service type
                <select
                  className={control}
                  value={kind}
                  onChange={(e) =>
                    setKind(e.target.value as DependencyInput["kind"])
                  }
                >
                  {kinds.map((k) => (
                    <option key={k}>{k}</option>
                  ))}
                </select>
              </label>
              <label className="block">
                Reason for dependency
                <textarea
                  className={control}
                  required
                  rows={3}
                  maxLength={500}
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                />
              </label>
              <label className="block">
                Evidence reference (optional)
                <input
                  className={control}
                  maxLength={200}
                  value={reference}
                  onChange={(e) => setReference(e.target.value)}
                />
              </label>
            </>
          )}
          {save.isError && (
            <p role="alert">
              {isAxiosError(save.error) && save.error.response?.status === 409
                ? "That direction is already recorded. Edit the existing relationship."
                : "Unable to save this change. Check the equipment and try again."}
            </p>
          )}
          <div className="flex flex-wrap justify-end gap-2">
            <Button
              type="button"
              variant="outline"
              disabled={save.isPending}
              onClick={() => done()}
            >
              Cancel
            </Button>
            <Button
              type="submit"
              className={remove ? undefined : activeButton}
              variant={remove ? "destructive" : "default"}
              disabled={save.isPending || source === target || !reason.trim()}
            >
              {action}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  )
}
