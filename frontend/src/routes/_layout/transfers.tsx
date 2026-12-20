import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { createFileRoute } from "@tanstack/react-router"
import { ArrowLeftRight, Check, PackageCheck, X } from "lucide-react"
import { useState } from "react"

import {
  AssetsService,
  LifecycleService,
  OrganizationsService,
  type TransferStatus,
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
import { Distribution, Panel } from "@/components/Orbital/Intelligence"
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

export const Route = createFileRoute("/_layout/transfers")({
  component: TransfersPage,
  head: () => ({
    meta: [
      {
        title: "Transfers — AssetOrbit",
      },
    ],
  }),
})

const TRANSFER_BADGE: Record<
  TransferStatus,
  { status: SemanticStatus; label: string }
> = {
  pending: { status: "attention", label: "Pending Approval" },
  approved: { status: "info", label: "Approved" },
  rejected: { status: "critical", label: "Rejected" },
  completed: { status: "ready", label: "Completed" },
}

function TransfersPage() {
  const queryClient = useQueryClient()
  const { activeOrg } = useOrganization()
  const { showSuccessToast, showErrorToast } = useCustomToast()

  const orgId = activeOrg?.id ?? ""
  const canApprove =
    activeOrg?.role === "admin" ||
    activeOrg?.role === "asset_manager" ||
    activeOrg?.role === "department_manager"
  const canReceive =
    activeOrg?.role === "admin" ||
    activeOrg?.role === "asset_manager" ||
    activeOrg?.role === "technician"

  const [assetId, setAssetId] = useState("")
  const [toSiteId, setToSiteId] = useState("none")
  const [reason, setReason] = useState("")

  const assetsQuery = useQuery({
    queryKey: ["org", orgId, "assets", "transfer-select"],
    queryFn: async () =>
      (
        await AssetsService.listAssets({
          path: { org_id: orgId },
          query: { limit: 100 },
        })
      ).data,
    enabled: Boolean(orgId),
  })

  const sitesQuery = useQuery({
    queryKey: ["org", orgId, "sites"],
    queryFn: async () =>
      (await OrganizationsService.listSites({ path: { org_id: orgId } })).data,
    enabled: Boolean(orgId),
  })

  const transfersQuery = useQuery({
    queryKey: ["org", orgId, "transfers"],
    queryFn: async () =>
      (await LifecycleService.listTransfers({ path: { org_id: orgId } })).data,
    enabled: Boolean(orgId),
  })

  const requestMutation = useMutation({
    mutationFn: async () =>
      LifecycleService.requestTransfer({
        path: { org_id: orgId },
        body: {
          asset_id: assetId,
          to_site_id: toSiteId === "none" ? null : toSiteId,
          reason: reason.trim(),
        },
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["org", orgId, "transfers"] })
      setReason("")
      showSuccessToast("Transfer requested")
    },
    onError: handleError.bind(showErrorToast),
  })

  const actionMutation = useMutation({
    mutationFn: async ({
      transferId,
      action,
    }: {
      transferId: string
      action: "approve" | "reject" | "receive"
    }) => {
      if (action === "approve") {
        return LifecycleService.approveTransfer({
          path: { org_id: orgId, transfer_id: transferId },
        })
      }
      if (action === "reject") {
        return LifecycleService.rejectTransfer({
          path: { org_id: orgId, transfer_id: transferId },
        })
      }
      return LifecycleService.receiveTransfer({
        path: { org_id: orgId, transfer_id: transferId },
      })
    },
    onSuccess: (_res, vars) => {
      queryClient.invalidateQueries({ queryKey: ["org", orgId, "transfers"] })
      queryClient.invalidateQueries({ queryKey: ["org", orgId, "assets"] })
      showSuccessToast(`Transfer ${vars.action}d`)
    },
    onError: handleError.bind(showErrorToast),
  })

  if (!activeOrg) {
    return (
      <EmptyState
        title="No active organization"
        description="Select an organization to manage asset transfers."
      />
    )
  }

  const activeAssets = (assetsQuery.data?.data ?? []).filter(
    (a) => a.status !== "retired",
  )
  const assetMap = new Map(
    (assetsQuery.data?.data ?? []).map((a) => [
      a.id,
      `${a.asset_code} · ${a.name}`,
    ]),
  )
  const siteMap = new Map(
    (sitesQuery.data?.data ?? []).map((s) => [s.id, s.name]),
  )
  const transfers = transfersQuery.data?.data ?? []

  return (
    <div className="space-y-6">
      <PageHeader
        title="Asset Transfers"
        description={`Controlled site and custodian transfers for ${activeOrg.name}.`}
      />

      {transfersQuery.data && (
        <Panel
          title="Transfer pipeline"
          description="Status of returned transfer records."
        >
          <Distribution
            segments={[
              {
                label: "Pending approval",
                value: transfers.filter((t) => t.status === "pending").length,
                tone: "attention",
              },
              {
                label: "Approved",
                value: transfers.filter((t) => t.status === "approved").length,
                tone: "indigo",
              },
              {
                label: "Completed",
                value: transfers.filter((t) => t.status === "completed").length,
                tone: "ready",
              },
              {
                label: "Rejected",
                value: transfers.filter((t) => t.status === "rejected").length,
                tone: "critical",
              },
            ]}
          />
        </Panel>
      )}
      {canApprove ? (
        <form
          onSubmit={(e) => {
            e.preventDefault()
            if (!assetId) return
            requestMutation.mutate()
          }}
          className="grid gap-3 rounded-xl border border-border bg-card p-5 orbital-shadow-subtle md:grid-cols-[1.2fr_1fr_1.4fr_auto] md:items-end"
        >
          <div className="space-y-1.5">
            <Label>Asset</Label>
            <Select value={assetId} onValueChange={setAssetId}>
              <SelectTrigger>
                <SelectValue placeholder="Select active asset" />
              </SelectTrigger>
              <SelectContent>
                {activeAssets.map((a) => (
                  <SelectItem key={a.id} value={a.id}>
                    {a.asset_code} · {a.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1.5">
            <Label>Destination site</Label>
            <Select value={toSiteId} onValueChange={setToSiteId}>
              <SelectTrigger>
                <SelectValue placeholder="Select site" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="none">Keep current site</SelectItem>
                {(sitesQuery.data?.data ?? []).map((s) => (
                  <SelectItem key={s.id} value={s.id}>
                    {s.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="transfer-reason">Reason</Label>
            <Input
              id="transfer-reason"
              placeholder="Production line reallocation"
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              required
            />
          </div>
          <LoadingButton type="submit" loading={requestMutation.isPending}>
            <ArrowLeftRight className="size-4" aria-hidden="true" />
            Request Transfer
          </LoadingButton>
        </form>
      ) : null}

      {transfersQuery.isLoading ? (
        <LoadingPanelSkeleton rows={4} />
      ) : transfersQuery.isError ? (
        <ErrorState onRetry={() => void transfersQuery.refetch()} />
      ) : transfers.length === 0 ? (
        <EmptyState
          icon={<ArrowLeftRight className="size-5" aria-hidden="true" />}
          title="No transfer requests"
          description="Asset transfer requests, approvals, and receiving acknowledgments will appear here."
        />
      ) : (
        <div className="divide-y divide-border rounded-xl border border-border bg-card orbital-shadow-subtle">
          {transfers.map((t) => {
            const badge = TRANSFER_BADGE[t.status]
            return (
              <div
                key={t.id}
                className="flex flex-wrap items-center justify-between gap-4 p-5"
              >
                <div className="min-w-0 space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="font-semibold text-foreground">
                      {assetMap.get(t.asset_id) ?? "Asset"}
                    </p>
                    <StatusBadge status={badge.status} label={badge.label} />
                  </div>
                  <p className="text-xs text-muted-foreground">
                    {t.from_site_id
                      ? (siteMap.get(t.from_site_id) ?? "—")
                      : "Unassigned"}
                    {" → "}
                    {t.to_site_id
                      ? (siteMap.get(t.to_site_id) ?? "—")
                      : "Unchanged"}
                    {" · "}
                    {t.reason}
                  </p>
                </div>

                <div className="flex items-center gap-2">
                  {t.status === "pending" && canApprove ? (
                    <>
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() =>
                          actionMutation.mutate({
                            transferId: t.id,
                            action: "approve",
                          })
                        }
                      >
                        <Check className="size-3.5" aria-hidden="true" />
                        Approve
                      </Button>
                      <Button
                        size="sm"
                        variant="ghost"
                        className="text-critical"
                        onClick={() =>
                          actionMutation.mutate({
                            transferId: t.id,
                            action: "reject",
                          })
                        }
                      >
                        <X className="size-3.5" aria-hidden="true" />
                        Reject
                      </Button>
                    </>
                  ) : null}
                  {t.status === "approved" && canReceive ? (
                    <Button
                      size="sm"
                      onClick={() =>
                        actionMutation.mutate({
                          transferId: t.id,
                          action: "receive",
                        })
                      }
                    >
                      <PackageCheck className="size-3.5" aria-hidden="true" />
                      Confirm Receipt
                    </Button>
                  ) : null}
                </div>
              </div>
            )
          })}
        </div>
      )}
    </div>
  )
}
