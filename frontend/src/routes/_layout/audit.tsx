import { useQuery } from "@tanstack/react-query"
import { createFileRoute, Link as RouterLink } from "@tanstack/react-router"
import { History, Search } from "lucide-react"
import { useState } from "react"

import { ReportingService } from "@/client"
import { PageHeader } from "@/components/Common/PageHeader"
import {
  EmptyState,
  ErrorState,
  LoadingPanelSkeleton,
} from "@/components/Common/StateFeedback"
import { Input } from "@/components/ui/input"
import { useOrganization } from "@/contexts/OrganizationContext"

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
        description="Chronological organization-wide audit trail across asset registration, maintenance, compliance, and cost events."
      />

      <div className="flex items-center gap-3 rounded-xl border border-border/70 bg-card p-4">
        <Search className="h-4 w-4 text-muted-foreground" />
        <Input
          placeholder="Search audit summaries..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          className="max-w-md"
        />
        <span className="ml-auto text-xs text-muted-foreground">
          {data ? data.total + " events" : "—"}
        </span>
      </div>

      {isLoading ? (
        <LoadingPanelSkeleton rows={5} />
      ) : isError || !data ? (
        <ErrorState
          title="Unable to load audit trail"
          description="Check your permissions or try again."
        />
      ) : data.items.length === 0 ? (
        <EmptyState
          title="No audit events found"
          description="No matching domain events were recorded."
        />
      ) : (
        <section className="ao-panel" aria-label="Audit activity">
          <div className="ao-panel-heading">
            <div>
              <h2>Activity timeline</h2>
              <p>
                Showing {data.items.length.toLocaleString()} of{" "}
                {data.total.toLocaleString()} matching events
              </p>
            </div>
          </div>
          <ol className="ao-audit-timeline">
            {data.items.map((ev) => (
              <li key={ev.id} className="ao-audit-event">
                <span className="ao-audit-icon">
                  <History className="size-4" />
                </span>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap justify-between gap-2">
                    <span className="font-semibold capitalize">
                      {ev.event_type.replace(/_/g, " ")}
                    </span>
                    <time
                      dateTime={ev.created_at}
                      className="text-xs text-muted-foreground"
                    >
                      {new Date(ev.created_at).toLocaleString()}
                    </time>
                  </div>
                  <p className="my-1 text-sm">{ev.summary}</p>
                  <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
                    <RouterLink
                      to="/assets/$assetId"
                      params={{ assetId: ev.asset_id }}
                      className="font-mono text-primary hover:underline"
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
