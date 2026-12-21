import { useQuery } from "@tanstack/react-query"
import { createFileRoute, Link as RouterLink } from "@tanstack/react-router"
import {
  ArrowLeftRight,
  DollarSign,
  FileCheck2,
  FileText,
  History,
  Package,
  Search,
  Wrench,
  X,
} from "lucide-react"
import { useMemo, useState } from "react"

import { ReportingService } from "@/client"
import { PageHeader } from "@/components/Common/PageHeader"
import {
  EmptyState,
  ErrorState,
  LoadingPanelSkeleton,
} from "@/components/Common/StateFeedback"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { useOrganization } from "@/contexts/OrganizationContext"

function EventIcon({ eventType }: { eventType: string }) {
  if (/maint|work_order|inspect|schedule/i.test(eventType)) {
    return <Wrench className="size-4" aria-hidden="true" />
  }
  if (/doc|complian|cert|verif/i.test(eventType)) {
    return <FileCheck2 className="size-4" aria-hidden="true" />
  }
  if (/transfer|site|move/i.test(eventType)) {
    return <ArrowLeftRight className="size-4" aria-hidden="true" />
  }
  if (/cost|expense|scenario/i.test(eventType)) {
    return <DollarSign className="size-4" aria-hidden="true" />
  }
  if (/asset|register|archive/i.test(eventType)) {
    return <Package className="size-4" aria-hidden="true" />
  }
  return <History className="size-4" aria-hidden="true" />
}

export const Route = createFileRoute("/_layout/audit")({
  component: AuditCentrePage,
  head: () => ({
    meta: [{ title: "Audit Centre — AssetOrbit" }],
  }),
})

function AuditCentrePage() {
  const { activeOrg } = useOrganization()
  const activeOrgId = activeOrg?.id
  const [search, setSearch] = useState("")
  const [eventTypeFilter, setEventTypeFilter] = useState("all")

  const { data, isLoading, isError } = useQuery({
    queryKey: ["org-audit", activeOrgId, search],
    queryFn: async () => {
      const res = await ReportingService.listOrganizationAuditEvents({
        path: { org_id: activeOrgId! },
        query: search.trim()
          ? { q: search.trim(), limit: 100 }
          : { limit: 100 },
      })
      return res.data
    },
    enabled: Boolean(activeOrgId),
  })

  const availableTypes = useMemo(() => {
    const seen = new Set<string>()
    for (const ev of data?.items ?? []) seen.add(ev.event_type)
    return Array.from(seen).sort()
  }, [data])

  const filteredItems = useMemo(() => {
    const items = data?.items ?? []
    if (eventTypeFilter === "all") return items
    return items.filter((ev) => ev.event_type === eventTypeFilter)
  }, [data, eventTypeFilter])

  if (!activeOrgId) {
    return (
      <EmptyState
        title="No organization selected"
        description="Select an organization to inspect audit activity."
      />
    )
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Audit Centre"
        description="Read-only chronology of recorded AssetEvent records across registration, maintenance, compliance, and cost activity."
        actions={
          <Button asChild size="sm" variant="outline" className="gap-1.5">
            <RouterLink to="/reports">
              <FileText className="size-3.5" aria-hidden="true" />
              Export audit report
            </RouterLink>
          </Button>
        }
      />

      <div className="flex flex-col gap-2 rounded-xl border border-border bg-card p-4 sm:flex-row sm:items-center">
        <div className="relative min-w-0 flex-1">
          <Search className="pointer-events-none absolute left-2.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            placeholder="Search audit summaries…"
            aria-label="Search audit events"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="h-9 pl-9 text-xs"
          />
        </div>
        {availableTypes.length > 1 ? (
          <Select value={eventTypeFilter} onValueChange={setEventTypeFilter}>
            <SelectTrigger
              aria-label="Filter by event type"
              className="h-9 w-full text-xs sm:w-[210px]"
            >
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All event types</SelectItem>
              {availableTypes.map((type) => (
                <SelectItem key={type} value={type} className="capitalize">
                  {type.replace(/_/g, " ")}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        ) : null}
        {search.trim() || eventTypeFilter !== "all" ? (
          <Button
            size="sm"
            variant="outline"
            onClick={() => {
              setSearch("")
              setEventTypeFilter("all")
            }}
            className="h-9 gap-1 text-xs"
          >
            <X className="size-3.5" aria-hidden="true" />
            Clear
          </Button>
        ) : null}
        <span className="shrink-0 text-xs tabular-nums text-muted-foreground sm:ml-2">
          {data ? `${filteredItems.length} of ${data.total} events` : "—"}
        </span>
      </div>

      {isLoading ? (
        <LoadingPanelSkeleton rows={5} />
      ) : isError || !data ? (
        <ErrorState
          title="Unable to load audit trail"
          description="Check your permissions or try again."
        />
      ) : filteredItems.length === 0 ? (
        <EmptyState
          title="No audit events found"
          description="No matching domain events were recorded for the active filters."
        />
      ) : (
        <section className="ao-panel" aria-label="Audit activity">
          <div className="ao-panel-heading">
            <div>
              <h2>Activity timeline</h2>
              <p>
                Showing {filteredItems.length.toLocaleString()} of{" "}
                {data.total.toLocaleString()} recorded events (most recent
                first)
              </p>
            </div>
          </div>
          <ol className="ao-audit-timeline">
            {filteredItems.map((ev) => (
              <li key={ev.id} className="ao-audit-event">
                <span className="ao-audit-icon">
                  <EventIcon eventType={ev.event_type} />
                </span>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap justify-between gap-2">
                    <span className="text-sm font-semibold capitalize text-foreground">
                      {ev.event_type.replace(/_/g, " ")}
                    </span>
                    <time
                      dateTime={ev.created_at}
                      className="text-xs tabular-nums text-muted-foreground"
                    >
                      {new Date(ev.created_at).toLocaleString()}
                    </time>
                  </div>
                  <p className="my-1 text-xs leading-relaxed text-foreground">
                    {ev.summary}
                  </p>
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
                    <RouterLink
                      to="/assets/$assetId"
                      params={{ assetId: ev.asset_id }}
                      className="orbital-mono whitespace-nowrap rounded border border-border bg-muted/60 px-1.5 py-0.5 text-[11px] text-primary hover:underline"
                    >
                      {ev.asset_code ?? ev.asset_id.slice(0, 8)}
                    </RouterLink>
                    <span>{ev.actor_email ?? "System"}</span>
                  </div>
                </div>
              </li>
            ))}
          </ol>
        </section>
      )}
    </div>
  )
}
