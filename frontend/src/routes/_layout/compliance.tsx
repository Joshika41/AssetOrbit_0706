import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { createFileRoute, Link as RouterLink } from "@tanstack/react-router"
import { Check, ExternalLink, Plus, Search, ShieldCheck, X } from "lucide-react"
import { useState } from "react"

import {
  AssetsService,
  ComplianceService,
  type ComplianceState,
  type RequirementType,
} from "@/client"
import { PageHeader } from "@/components/Common/PageHeader"
import {
  EmptyState,
  ErrorState,
  LoadingPanelSkeleton,
} from "@/components/Common/StateFeedback"
import {
  type SemanticStatus,
  StatusBadge,
} from "@/components/Common/StatusBadge"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { LoadingButton } from "@/components/ui/loading-button"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { useOrganization } from "@/contexts/OrganizationContext"
import useCustomToast from "@/hooks/useCustomToast"
import { handleError } from "@/utils"

export const Route = createFileRoute("/_layout/compliance")({
  component: CompliancePage,
  head: () => ({
    meta: [
      {
        title: "Compliance — AssetOrbit",
      },
    ],
  }),
})

const COMPLIANCE_BADGE: Record<
  ComplianceState,
  { status: SemanticStatus; label: string }
> = {
  valid: { status: "ready", label: "Valid" },
  expiring_soon: { status: "attention", label: "Expiring Soon" },
  expired: { status: "critical", label: "Expired" },
  missing: { status: "critical", label: "Missing" },
  pending_verification: { status: "info", label: "Pending Verification" },
  rejected: { status: "critical", label: "Rejected" },
  not_applicable: { status: "neutral", label: "Not Applicable" },
}

function fmtDate(iso?: string | null) {
  if (!iso) return "—"
  return new Date(iso).toLocaleDateString(undefined, {
    year: "numeric",
    month: "short",
    day: "numeric",
  })
}

function CompliancePage() {
  const queryClient = useQueryClient()
  const { activeOrg, canManageStructure } = useOrganization()
  const { showSuccessToast, showErrorToast } = useCustomToast()
  const orgId = activeOrg?.id ?? ""

  const [search, setSearch] = useState("")
  const [stateFilter, setStateFilter] = useState("all")

  const [reqTitle, setReqTitle] = useState("")
  const [reqType, setReqType] = useState<RequirementType>("safety_inspection")
  const [reqAssetId, setReqAssetId] = useState("all")

  const overviewQuery = useQuery({
    queryKey: ["org", orgId, "compliance", "overview"],
    queryFn: async () =>
      (
        await ComplianceService.getComplianceOverview({
          path: { org_id: orgId },
        })
      ).data,
    enabled: Boolean(orgId),
  })

  const assetsQuery = useQuery({
    queryKey: ["org", orgId, "assets", "compliance-select"],
    queryFn: async () =>
      (
        await AssetsService.listAssets({
          path: { org_id: orgId },
          query: { limit: 100 },
        })
      ).data,
    enabled: Boolean(orgId),
  })

  const createReqMutation = useMutation({
    mutationFn: async () =>
      ComplianceService.createComplianceRequirement({
        path: { org_id: orgId },
        body: {
          title: reqTitle.trim(),
          requirement_type: reqType,
          asset_id: reqAssetId === "all" ? null : reqAssetId,
          is_mandatory: true,
          warning_days: 30,
        },
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({
        queryKey: ["org", orgId, "compliance"],
      })
      setReqTitle("")
      showSuccessToast("Compliance requirement created")
    },
    onError: handleError.bind(showErrorToast),
  })

  const verifyMutation = useMutation({
    mutationFn: async ({
      docId,
      status,
    }: {
      docId: string
      status: "verified" | "rejected"
    }) =>
      ComplianceService.verifyAssetDocument({
        path: { org_id: orgId, doc_id: docId },
        body: {
          status,
          notes:
            status === "verified"
              ? "Verified in Compliance workspace"
              : "Rejected — please upload renewed evidence",
        },
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({
        queryKey: ["org", orgId, "compliance"],
      })
      showSuccessToast("Document verification updated")
    },
    onError: handleError.bind(showErrorToast),
  })

  if (!activeOrg) {
    return (
      <EmptyState
        title="No active organization"
        description="Select an organization to view compliance requirements and evidence."
      />
    )
  }

  const summary = overviewQuery.data?.summary
  const items = (overviewQuery.data?.items ?? []).filter((item) => {
    if (stateFilter !== "all" && item.state !== stateFilter) return false
    if (search.trim()) {
      const q = search.trim().toLowerCase()
      return (
        item.asset_code.toLowerCase().includes(q) ||
        item.asset_name.toLowerCase().includes(q) ||
        item.requirement_title.toLowerCase().includes(q)
      )
    }
    return true
  })

  return (
    <div className="space-y-6">
      <PageHeader
        title="Compliance & Document Vault"
        description={`Deterministic compliance evaluation and verified evidence for ${activeOrg.name}.`}
      />

      {summary ? (
        <div className="grid gap-3 sm:grid-cols-3 lg:grid-cols-6">
          {[
            { label: "Valid", value: summary.valid },
            { label: "Expiring Soon", value: summary.expiring_soon },
            { label: "Expired", value: summary.expired },
            { label: "Missing", value: summary.missing },
            { label: "Pending Review", value: summary.pending_verification },
            { label: "Rejected", value: summary.rejected },
          ].map((stat) => (
            <div
              key={stat.label}
              className="rounded-xl border border-border bg-card px-4 py-3 orbital-shadow-subtle"
            >
              <p className="text-xs font-medium text-muted-foreground">
                {stat.label}
              </p>
              <p className="orbital-mono mt-1 text-2xl font-bold text-foreground">
                {stat.value}
              </p>
            </div>
          ))}
        </div>
      ) : null}

      {canManageStructure ? (
        <form
          onSubmit={(e) => {
            e.preventDefault()
            createReqMutation.mutate()
          }}
          className="grid gap-3 rounded-xl border border-border bg-card p-4 orbital-shadow-subtle md:grid-cols-[1.4fr_1fr_1.1fr_auto] md:items-end"
        >
          <div className="space-y-1.5">
            <Label htmlFor="req-title">Requirement title</Label>
            <Input
              id="req-title"
              placeholder="Annual Safety Inspection Certificate"
              value={reqTitle}
              onChange={(e) => setReqTitle(e.target.value)}
              required
            />
          </div>
          <div className="space-y-1.5">
            <Label>Type</Label>
            <Select
              value={reqType}
              onValueChange={(v) => setReqType(v as RequirementType)}
            >
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="safety_inspection">
                  Safety Inspection
                </SelectItem>
                <SelectItem value="calibration">Calibration</SelectItem>
                <SelectItem value="operating_permit">
                  Operating Permit
                </SelectItem>
                <SelectItem value="warranty">Warranty</SelectItem>
                <SelectItem value="insurance">Insurance</SelectItem>
                <SelectItem value="service_agreement">
                  Service Agreement
                </SelectItem>
                <SelectItem value="commissioning">Commissioning</SelectItem>
                <SelectItem value="other">Other</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1.5">
            <Label>Scope</Label>
            <Select value={reqAssetId} onValueChange={setReqAssetId}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All organization assets</SelectItem>
                {(assetsQuery.data?.data ?? []).map((a) => (
                  <SelectItem key={a.id} value={a.id}>
                    {a.asset_code} · {a.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <LoadingButton type="submit" loading={createReqMutation.isPending}>
            <Plus className="size-4" aria-hidden="true" />
            Add Requirement
          </LoadingButton>
        </form>
      ) : null}

      <div className="grid gap-3 rounded-xl border border-border bg-card p-4 orbital-shadow-subtle md:grid-cols-[1.5fr_1fr]">
        <div className="relative">
          <Search
            className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
            aria-hidden="true"
          />
          <Input
            placeholder="Search asset code, name, or requirement..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="pl-9"
          />
        </div>
        <Select value={stateFilter} onValueChange={setStateFilter}>
          <SelectTrigger>
            <SelectValue placeholder="Filter by state" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All compliance states</SelectItem>
            <SelectItem value="missing">Missing</SelectItem>
            <SelectItem value="expired">Expired</SelectItem>
            <SelectItem value="expiring_soon">Expiring Soon</SelectItem>
            <SelectItem value="pending_verification">
              Pending Verification
            </SelectItem>
            <SelectItem value="rejected">Rejected</SelectItem>
            <SelectItem value="valid">Valid</SelectItem>
          </SelectContent>
        </Select>
      </div>

      {overviewQuery.isLoading ? (
        <LoadingPanelSkeleton rows={5} />
      ) : overviewQuery.isError ? (
        <ErrorState onRetry={() => void overviewQuery.refetch()} />
      ) : items.length === 0 ? (
        <EmptyState
          icon={<ShieldCheck className="size-5" aria-hidden="true" />}
          title="No matching compliance items"
          description="Compliance requirements and asset evidence matching your filters will appear here."
        />
      ) : (
        <div className="overflow-x-auto rounded-xl border border-border bg-card orbital-shadow-subtle">
          <table className="w-full min-w-[740px] border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-border bg-muted/40 text-xs font-semibold text-muted-foreground">
                <th className="px-5 py-3">Asset</th>
                <th className="px-4 py-3">Requirement</th>
                <th className="px-4 py-3">State</th>
                <th className="px-4 py-3">Expiry</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {items.map((item) => {
                const badge = COMPLIANCE_BADGE[item.state]
                return (
                  <tr
                    key={`${item.asset_id}-${item.requirement_id}`}
                    className="hover:bg-accent/30"
                  >
                    <td className="px-5 py-3.5">
                      <RouterLink
                        to="/assets/$assetId"
                        params={{ assetId: item.asset_id }}
                        className="group inline-flex items-center gap-1.5 font-semibold text-foreground hover:text-primary"
                      >
                        <span className="orbital-mono rounded border border-border bg-muted/60 px-1.5 py-0.5 text-xs">
                          {item.asset_code}
                        </span>
                        <span>{item.asset_name}</span>
                        <ExternalLink
                          className="size-3 opacity-60 group-hover:opacity-100"
                          aria-hidden="true"
                        />
                      </RouterLink>
                    </td>
                    <td className="px-4 py-3.5">
                      <p className="font-medium text-foreground">
                        {item.requirement_title}
                      </p>
                      <p className="text-xs text-muted-foreground">
                        {item.is_mandatory ? "Mandatory" : "Optional"}
                      </p>
                    </td>
                    <td className="px-4 py-3.5">
                      <StatusBadge status={badge.status} label={badge.label} />
                    </td>
                    <td className="orbital-mono px-4 py-3.5 text-xs text-muted-foreground">
                      {fmtDate(item.expiry_date)}
                    </td>
                    <td className="px-4 py-3.5 text-right">
                      <div className="inline-flex items-center gap-1.5">
                        {canManageStructure &&
                        item.document_id &&
                        item.state === "pending_verification" ? (
                          <>
                            <Button
                              size="sm"
                              variant="outline"
                              onClick={() =>
                                verifyMutation.mutate({
                                  docId: item.document_id!,
                                  status: "verified",
                                })
                              }
                            >
                              <Check className="size-3.5" aria-hidden="true" />
                              Verify
                            </Button>
                            <Button
                              size="sm"
                              variant="ghost"
                              className="text-critical"
                              onClick={() =>
                                verifyMutation.mutate({
                                  docId: item.document_id!,
                                  status: "rejected",
                                })
                              }
                            >
                              <X className="size-3.5" aria-hidden="true" />
                              Reject
                            </Button>
                          </>
                        ) : null}
                        <Button asChild size="sm" variant="ghost">
                          <RouterLink
                            to="/assets/$assetId"
                            params={{ assetId: item.asset_id }}
                          >
                            Open Passport
                          </RouterLink>
                        </Button>
                      </div>
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  )
}
