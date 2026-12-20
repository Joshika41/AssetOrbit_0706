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
        query: search.trim() ? { q: search.trim(), limit: 100 } : { limit: 100 },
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
          {data?.total ?? 0} event(s)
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
        <div className="rounded-xl border border-border/70 bg-card p-6">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-border/70 text-xs uppercase text-muted-foreground">
                <tr>
                  <th className="py-2 pr-4">Timestamp</th>
                  <th className="py-2 pr-4">Asset</th>
                  <th className="py-2 pr-4">Event</th>
                  <th className="py-2 pr-4">Actor</th>
                  <th className="py-2">Summary</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border/50">
                {data.items.map((ev) => (
                  <tr key={ev.id}>
                    <td className="py-2.5 pr-4 font-mono text-xs text-muted-foreground">
                      {new Date(ev.created_at).toLocaleString()}
                    </td>
                    <td className="py-2.5 pr-4">
                      <RouterLink
                        to="/assets/$assetId"
                        params={{ assetId: ev.asset_id }}
                        className="font-mono text-xs font-medium text-primary hover:underline"
                      >
                        {ev.asset_code ?? ev.asset_id.slice(0, 8)}
                      </RouterLink>
                    </td>
                    <td className="py-2.5 pr-4 font-mono text-xs">
                      <span className="inline-flex items-center gap-1 rounded bg-muted px-2 py-0.5">
                        <History className="h-3 w-3" />
                        {ev.event_type}
                      </span>
                    </td>
                    <td className="py-2.5 pr-4 text-xs text-muted-foreground">
                      {ev.actor_email ?? "System"}
                    </td>
                    <td className="py-2.5">{ev.summary}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  )
}
