import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { createFileRoute } from "@tanstack/react-router"
import { CheckCircle2, ClipboardCheck, Plus, Wrench } from "lucide-react"
import { useState } from "react"

import {
  AssetsService,
  type InspectionOutcome,
  LifecycleService,
  type PreventiveIntervalUnit,
  type WorkOrderPriority,
  type WorkOrderStatus,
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
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { useOrganization } from "@/contexts/OrganizationContext"
import useCustomToast from "@/hooks/useCustomToast"
import { handleError } from "@/utils"

export const Route = createFileRoute("/_layout/maintenance")({
  component: MaintenancePage,
  head: () => ({
    meta: [
      {
        title: "Maintenance — AssetOrbit",
      },
    ],
  }),
})

const WO_STATUS_BADGE: Record<
  WorkOrderStatus,
  { status: SemanticStatus; label: string }
> = {
  open: { status: "critical", label: "Open" },
  in_progress: { status: "info", label: "In Progress" },
  on_hold: { status: "attention", label: "On Hold" },
  resolved: { status: "ready", label: "Resolved" },
  verified: { status: "ready", label: "Verified" },
}

function fmtDate(iso?: string | null) {
  if (!iso) return "—"
  return new Date(iso).toLocaleDateString(undefined, {
    year: "numeric",
    month: "short",
    day: "numeric",
  })
}

function MaintenancePage() {
  const queryClient = useQueryClient()
  const { activeOrg, canManageStructure } = useOrganization()
  const { showSuccessToast, showErrorToast } = useCustomToast()

  const orgId = activeOrg?.id ?? ""
  const canExecute =
    activeOrg?.role === "admin" ||
    activeOrg?.role === "asset_manager" ||
    activeOrg?.role === "technician"

  // Create Preventive Schedule form
  const [schedAssetId, setSchedAssetId] = useState("")
  const [schedTitle, setSchedTitle] = useState("")
  const [schedInterval, setSchedInterval] =
    useState<PreventiveIntervalUnit>("monthly")
  const [schedDueDate, setSchedDueDate] = useState("")

  // Create Work Order form
  const [woAssetId, setWoAssetId] = useState("")
  const [woTitle, setWoTitle] = useState("")
  const [woDesc, setWoDesc] = useState("")
  const [woPriority, setWoPriority] = useState<WorkOrderPriority>("medium")

  // Create Inspection form
  const [inspAssetId, setInspAssetId] = useState("")
  const [inspTitle, setInspTitle] = useState("")

  const assetsQuery = useQuery({
    queryKey: ["org", orgId, "assets", "lifecycle-select"],
    queryFn: async () =>
      (
        await AssetsService.listAssets({
          path: { org_id: orgId },
          query: { limit: 100 },
        })
      ).data,
    enabled: Boolean(orgId),
  })

  const schedulesQuery = useQuery({
    queryKey: ["org", orgId, "preventive-schedules"],
    queryFn: async () =>
      (
        await LifecycleService.listPreventiveSchedules({
          path: { org_id: orgId },
        })
      ).data,
    enabled: Boolean(orgId),
  })

  const workOrdersQuery = useQuery({
    queryKey: ["org", orgId, "work-orders"],
    queryFn: async () =>
      (await LifecycleService.listWorkOrders({ path: { org_id: orgId } })).data,
    enabled: Boolean(orgId),
  })

  const inspectionsQuery = useQuery({
    queryKey: ["org", orgId, "inspections"],
    queryFn: async () =>
      (await LifecycleService.listInspections({ path: { org_id: orgId } }))
        .data,
    enabled: Boolean(orgId),
  })

  const createSchedMutation = useMutation({
    mutationFn: async () =>
      LifecycleService.createPreventiveSchedule({
        path: { org_id: orgId },
        body: {
          asset_id: schedAssetId,
          title: schedTitle.trim(),
          interval_unit: schedInterval,
          interval_value: 1,
          next_due_date: new Date(`${schedDueDate}T09:00:00Z`).toISOString(),
        },
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({
        queryKey: ["org", orgId, "preventive-schedules"],
      })
      setSchedTitle("")
      setSchedDueDate("")
      showSuccessToast("Preventive schedule created")
    },
    onError: handleError.bind(showErrorToast),
  })

  const completeSchedMutation = useMutation({
    mutationFn: async (scheduleId: string) =>
      LifecycleService.completePreventiveSchedule({
        path: { org_id: orgId, schedule_id: scheduleId },
        body: { notes: "Completed via Maintenance workspace" },
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({
        queryKey: ["org", orgId, "preventive-schedules"],
      })
      showSuccessToast("Preventive maintenance completed; next due updated")
    },
    onError: handleError.bind(showErrorToast),
  })

  const createWoMutation = useMutation({
    mutationFn: async () =>
      LifecycleService.createWorkOrder({
        path: { org_id: orgId },
        body: {
          asset_id: woAssetId,
          title: woTitle.trim(),
          description: woDesc.trim(),
          priority: woPriority,
        },
      }),
    onSuccess: (res) => {
      queryClient.invalidateQueries({ queryKey: ["org", orgId, "work-orders"] })
      setWoTitle("")
      setWoDesc("")
      showSuccessToast(`Opened ${res.data.wo_number}`)
    },
    onError: handleError.bind(showErrorToast),
  })

  const updateWoStatusMutation = useMutation({
    mutationFn: async ({
      woId,
      status,
    }: {
      woId: string
      status: WorkOrderStatus
    }) =>
      LifecycleService.updateWorkOrder({
        path: { org_id: orgId, wo_id: woId },
        body: { status },
      }),
    onSuccess: (res) => {
      queryClient.invalidateQueries({ queryKey: ["org", orgId, "work-orders"] })
      queryClient.invalidateQueries({ queryKey: ["org", orgId, "assets"] })
      showSuccessToast(`${res.data.wo_number} → ${res.data.status}`)
    },
    onError: handleError.bind(showErrorToast),
  })

  const createInspMutation = useMutation({
    mutationFn: async () =>
      LifecycleService.createInspection({
        path: { org_id: orgId },
        body: { asset_id: inspAssetId, title: inspTitle.trim() },
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["org", orgId, "inspections"] })
      setInspTitle("")
      showSuccessToast("Inspection scheduled")
    },
    onError: handleError.bind(showErrorToast),
  })

  const completeInspMutation = useMutation({
    mutationFn: async ({
      inspId,
      outcome,
    }: {
      inspId: string
      outcome: InspectionOutcome
    }) =>
      LifecycleService.completeInspection({
        path: { org_id: orgId, inspection_id: inspId },
        body: {
          outcome,
          findings:
            outcome === "fail"
              ? "Failed inspection check — follow-up required"
              : "Inspection passed",
        },
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["org", orgId, "inspections"] })
      showSuccessToast("Inspection recorded")
    },
    onError: handleError.bind(showErrorToast),
  })

  const convertInspMutation = useMutation({
    mutationFn: async (inspId: string) =>
      LifecycleService.convertFailedInspectionToWorkOrder({
        path: { org_id: orgId, inspection_id: inspId },
      }),
    onSuccess: (res) => {
      queryClient.invalidateQueries({ queryKey: ["org", orgId, "inspections"] })
      queryClient.invalidateQueries({ queryKey: ["org", orgId, "work-orders"] })
      showSuccessToast(`Linked to ${res.data.wo_number}`)
    },
    onError: handleError.bind(showErrorToast),
  })

  if (!activeOrg) {
    return (
      <EmptyState
        title="No active organization"
        description="Select an organization to manage maintenance, work orders, and inspections."
      />
    )
  }

  const assets = (assetsQuery.data?.data ?? []).filter(
    (a) => a.status !== "retired",
  )
  const assetMap = new Map(
    (assetsQuery.data?.data ?? []).map((a) => [
      a.id,
      `${a.asset_code} · ${a.name}`,
    ]),
  )

  const schedules = schedulesQuery.data?.data ?? []
  const workOrders = workOrdersQuery.data?.data ?? []
  const inspections = inspectionsQuery.data?.data ?? []

  const nowMs = Date.now()
  const overdueCount = schedules.filter(
    (s) => new Date(s.next_due_date).getTime() < nowMs,
  ).length
  const openWoCount = workOrders.filter(
    (w) =>
      w.status === "open" ||
      w.status === "in_progress" ||
      w.status === "on_hold",
  ).length
  const failedInspCount = inspections.filter(
    (i) => i.outcome === "fail" && !i.linked_work_order_id,
  ).length

  return (
    <div className="space-y-6">
      <PageHeader
        title="Maintenance & Inspections"
        description={`Preventive schedules, corrective work orders, and inspection checklists for ${activeOrg.name}.`}
      />

      {/* Real persisted operational counts */}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {[
          { label: "Preventive schedules", value: schedules.length },
          { label: "Overdue schedules", value: overdueCount },
          { label: "Open work orders", value: openWoCount },
          { label: "Unlinked failed inspections", value: failedInspCount },
        ].map((stat) => (
          <div
            key={stat.label}
            className="rounded-xl border border-border bg-card px-4 py-3.5 orbital-shadow-subtle"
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

      <Tabs defaultValue="work-orders" className="space-y-4">
        <TabsList className="bg-muted/70 p-1">
          <TabsTrigger value="work-orders">Work Orders</TabsTrigger>
          <TabsTrigger value="preventive">Preventive Schedules</TabsTrigger>
          <TabsTrigger value="inspections">Inspections</TabsTrigger>
        </TabsList>

        {/* WORK ORDERS */}
        <TabsContent
          value="work-orders"
          className="space-y-5 rounded-xl border border-border bg-card p-5 orbital-shadow-subtle"
        >
          {canExecute ? (
            <form
              onSubmit={(e) => {
                e.preventDefault()
                if (!woAssetId) return
                createWoMutation.mutate()
              }}
              className="grid gap-3 rounded-lg border border-border bg-muted/30 p-4 md:grid-cols-[1.1fr_1.1fr_1.3fr_0.8fr_auto] md:items-end"
            >
              <div className="space-y-1.5">
                <Label>Asset</Label>
                <Select value={woAssetId} onValueChange={setWoAssetId}>
                  <SelectTrigger>
                    <SelectValue placeholder="Select asset" />
                  </SelectTrigger>
                  <SelectContent>
                    {assets.map((a) => (
                      <SelectItem key={a.id} value={a.id}>
                        {a.asset_code} · {a.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="wo-title">Fault title</Label>
                <Input
                  id="wo-title"
                  placeholder="Spindle vibration fault"
                  value={woTitle}
                  onChange={(e) => setWoTitle(e.target.value)}
                  required
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="wo-desc">Description</Label>
                <Input
                  id="wo-desc"
                  placeholder="Observed symptoms or fault details"
                  value={woDesc}
                  onChange={(e) => setWoDesc(e.target.value)}
                  required
                />
              </div>
              <div className="space-y-1.5">
                <Label>Priority</Label>
                <Select
                  value={woPriority}
                  onValueChange={(v) => setWoPriority(v as WorkOrderPriority)}
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="low">Low</SelectItem>
                    <SelectItem value="medium">Medium</SelectItem>
                    <SelectItem value="high">High</SelectItem>
                    <SelectItem value="critical">Critical</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <LoadingButton type="submit" loading={createWoMutation.isPending}>
                <Plus className="size-4" aria-hidden="true" />
                Open WO
              </LoadingButton>
            </form>
          ) : null}

          {workOrdersQuery.isLoading ? (
            <LoadingPanelSkeleton rows={4} />
          ) : workOrdersQuery.isError ? (
            <ErrorState onRetry={() => void workOrdersQuery.refetch()} />
          ) : workOrders.length === 0 ? (
            <EmptyState
              icon={<Wrench className="size-5" aria-hidden="true" />}
              title="No work orders yet"
              description="Corrective work orders will appear here when created or converted from failed inspections."
            />
          ) : (
            <div className="overflow-x-auto rounded-lg border border-border">
              <table className="w-full min-w-[740px] border-collapse text-left text-sm">
                <thead>
                  <tr className="border-b border-border bg-muted/40 text-xs font-semibold text-muted-foreground">
                    <th className="px-4 py-2.5">WO #</th>
                    <th className="px-4 py-2.5">Asset</th>
                    <th className="px-4 py-2.5">Title</th>
                    <th className="px-4 py-2.5">Priority</th>
                    <th className="px-4 py-2.5">Status</th>
                    {canExecute ? (
                      <th className="px-4 py-2.5 text-right">Workflow</th>
                    ) : null}
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {workOrders.map((wo) => {
                    const st = WO_STATUS_BADGE[wo.status]
                    return (
                      <tr key={wo.id}>
                        <td className="px-4 py-3">
                          <span className="orbital-mono rounded border border-border bg-muted/60 px-2 py-0.5 text-xs font-semibold">
                            {wo.wo_number}
                          </span>
                        </td>
                        <td className="px-4 py-3 text-xs text-muted-foreground">
                          {assetMap.get(wo.asset_id) ?? "—"}
                        </td>
                        <td className="px-4 py-3">
                          <p className="font-medium text-foreground">
                            {wo.title}
                          </p>
                          <p className="line-clamp-1 text-xs text-muted-foreground">
                            {wo.description}
                          </p>
                        </td>
                        <td className="px-4 py-3 text-xs capitalize text-muted-foreground">
                          {wo.priority}
                        </td>
                        <td className="px-4 py-3">
                          <StatusBadge status={st.status} label={st.label} />
                        </td>
                        {canExecute ? (
                          <td className="px-4 py-3 text-right">
                            <div className="inline-flex items-center gap-1.5">
                              {wo.status === "open" ? (
                                <Button
                                  size="sm"
                                  variant="outline"
                                  onClick={() =>
                                    updateWoStatusMutation.mutate({
                                      woId: wo.id,
                                      status: "in_progress",
                                    })
                                  }
                                >
                                  Start
                                </Button>
                              ) : null}
                              {wo.status === "in_progress" ? (
                                <>
                                  <Button
                                    size="sm"
                                    variant="outline"
                                    onClick={() =>
                                      updateWoStatusMutation.mutate({
                                        woId: wo.id,
                                        status: "on_hold",
                                      })
                                    }
                                  >
                                    Hold
                                  </Button>
                                  <Button
                                    size="sm"
                                    onClick={() =>
                                      updateWoStatusMutation.mutate({
                                        woId: wo.id,
                                        status: "resolved",
                                      })
                                    }
                                  >
                                    Resolve
                                  </Button>
                                </>
                              ) : null}
                              {wo.status === "on_hold" ? (
                                <Button
                                  size="sm"
                                  variant="outline"
                                  onClick={() =>
                                    updateWoStatusMutation.mutate({
                                      woId: wo.id,
                                      status: "in_progress",
                                    })
                                  }
                                >
                                  Resume
                                </Button>
                              ) : null}
                              {wo.status === "resolved" &&
                              canManageStructure ? (
                                <Button
                                  size="sm"
                                  onClick={() =>
                                    updateWoStatusMutation.mutate({
                                      woId: wo.id,
                                      status: "verified",
                                    })
                                  }
                                >
                                  Verify
                                </Button>
                              ) : null}
                            </div>
                          </td>
                        ) : null}
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          )}
        </TabsContent>

        {/* PREVENTIVE SCHEDULES */}
        <TabsContent
          value="preventive"
          className="space-y-5 rounded-xl border border-border bg-card p-5 orbital-shadow-subtle"
        >
          {canManageStructure ? (
            <form
              onSubmit={(e) => {
                e.preventDefault()
                if (!schedAssetId || !schedDueDate) return
                createSchedMutation.mutate()
              }}
              className="grid gap-3 rounded-lg border border-border bg-muted/30 p-4 md:grid-cols-[1.2fr_1.3fr_0.8fr_0.9fr_auto] md:items-end"
            >
              <div className="space-y-1.5">
                <Label>Asset</Label>
                <Select value={schedAssetId} onValueChange={setSchedAssetId}>
                  <SelectTrigger>
                    <SelectValue placeholder="Select asset" />
                  </SelectTrigger>
                  <SelectContent>
                    {assets.map((a) => (
                      <SelectItem key={a.id} value={a.id}>
                        {a.asset_code} · {a.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="sched-title">Schedule title</Label>
                <Input
                  id="sched-title"
                  placeholder="Monthly filter inspection"
                  value={schedTitle}
                  onChange={(e) => setSchedTitle(e.target.value)}
                  required
                />
              </div>
              <div className="space-y-1.5">
                <Label>Interval</Label>
                <Select
                  value={schedInterval}
                  onValueChange={(v) =>
                    setSchedInterval(v as PreventiveIntervalUnit)
                  }
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="daily">Daily</SelectItem>
                    <SelectItem value="weekly">Weekly</SelectItem>
                    <SelectItem value="monthly">Monthly</SelectItem>
                    <SelectItem value="custom_days">Custom Days</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="sched-due">Next due</Label>
                <Input
                  id="sched-due"
                  type="date"
                  value={schedDueDate}
                  onChange={(e) => setSchedDueDate(e.target.value)}
                  required
                />
              </div>
              <LoadingButton
                type="submit"
                loading={createSchedMutation.isPending}
              >
                <Plus className="size-4" aria-hidden="true" />
                Add Schedule
              </LoadingButton>
            </form>
          ) : null}

          {schedules.length === 0 ? (
            <EmptyState
              title="No preventive schedules"
              description="Add a recurring maintenance schedule to track upcoming and overdue maintenance."
            />
          ) : (
            <div className="divide-y divide-border rounded-lg border border-border">
              {schedules.map((s) => {
                const isOverdue = new Date(s.next_due_date).getTime() < nowMs
                return (
                  <div
                    key={s.id}
                    className="flex flex-wrap items-center justify-between gap-4 p-4"
                  >
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="font-semibold text-foreground">
                          {s.title}
                        </p>
                        <StatusBadge
                          status={isOverdue ? "critical" : "info"}
                          label={isOverdue ? "Overdue" : "Scheduled"}
                        />
                      </div>
                      <p className="text-xs text-muted-foreground">
                        {assetMap.get(s.asset_id) ?? "—"} · Every{" "}
                        {s.interval_value} {s.interval_unit} · Next due:{" "}
                        <span className="orbital-mono text-foreground">
                          {fmtDate(s.next_due_date)}
                        </span>
                      </p>
                    </div>
                    {canExecute ? (
                      <Button
                        size="sm"
                        variant="outline"
                        disabled={completeSchedMutation.isPending}
                        onClick={() => completeSchedMutation.mutate(s.id)}
                      >
                        <CheckCircle2 className="size-3.5" aria-hidden="true" />
                        Complete Occurrence
                      </Button>
                    ) : null}
                  </div>
                )
              })}
            </div>
          )}
        </TabsContent>

        {/* INSPECTIONS */}
        <TabsContent
          value="inspections"
          className="space-y-5 rounded-xl border border-border bg-card p-5 orbital-shadow-subtle"
        >
          {canExecute ? (
            <form
              onSubmit={(e) => {
                e.preventDefault()
                if (!inspAssetId) return
                createInspMutation.mutate()
              }}
              className="grid gap-3 rounded-lg border border-border bg-muted/30 p-4 md:grid-cols-[1.2fr_1.5fr_auto] md:items-end"
            >
              <div className="space-y-1.5">
                <Label>Asset</Label>
                <Select value={inspAssetId} onValueChange={setInspAssetId}>
                  <SelectTrigger>
                    <SelectValue placeholder="Select asset" />
                  </SelectTrigger>
                  <SelectContent>
                    {assets.map((a) => (
                      <SelectItem key={a.id} value={a.id}>
                        {a.asset_code} · {a.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="insp-title">Inspection title</Label>
                <Input
                  id="insp-title"
                  placeholder="Safety & guarding checklist"
                  value={inspTitle}
                  onChange={(e) => setInspTitle(e.target.value)}
                  required
                />
              </div>
              <LoadingButton
                type="submit"
                loading={createInspMutation.isPending}
              >
                <ClipboardCheck className="size-4" aria-hidden="true" />
                Schedule Inspection
              </LoadingButton>
            </form>
          ) : null}

          {inspections.length === 0 ? (
            <EmptyState
              title="No inspections recorded"
              description="Schedule an inspection to record pass/fail findings and convert failures into work orders."
            />
          ) : (
            <div className="divide-y divide-border rounded-lg border border-border">
              {inspections.map((insp) => (
                <div
                  key={insp.id}
                  className="flex flex-wrap items-center justify-between gap-4 p-4"
                >
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="font-semibold text-foreground">
                        {insp.title}
                      </p>
                      {insp.outcome ? (
                        <StatusBadge
                          status={
                            insp.outcome === "pass"
                              ? "ready"
                              : insp.outcome === "fail"
                                ? "critical"
                                : "neutral"
                          }
                          label={insp.outcome.toUpperCase()}
                        />
                      ) : (
                        <StatusBadge status="info" label="Scheduled" />
                      )}
                    </div>
                    <p className="text-xs text-muted-foreground">
                      {assetMap.get(insp.asset_id) ?? "—"}
                      {insp.findings ? ` · ${insp.findings}` : ""}
                    </p>
                  </div>

                  {canExecute ? (
                    <div className="flex flex-wrap items-center gap-2">
                      {insp.status === "scheduled" ? (
                        <>
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() =>
                              completeInspMutation.mutate({
                                inspId: insp.id,
                                outcome: "pass",
                              })
                            }
                          >
                            Pass
                          </Button>
                          <Button
                            size="sm"
                            variant="destructive"
                            onClick={() =>
                              completeInspMutation.mutate({
                                inspId: insp.id,
                                outcome: "fail",
                              })
                            }
                          >
                            Fail
                          </Button>
                        </>
                      ) : null}
                      {insp.outcome === "fail" && !insp.linked_work_order_id ? (
                        <Button
                          size="sm"
                          onClick={() => convertInspMutation.mutate(insp.id)}
                        >
                          Convert to Work Order
                        </Button>
                      ) : null}
                    </div>
                  ) : null}
                </div>
              ))}
            </div>
          )}
        </TabsContent>
      </Tabs>
    </div>
  )
}
