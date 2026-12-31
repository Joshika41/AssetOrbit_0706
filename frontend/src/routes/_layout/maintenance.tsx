import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { createFileRoute, Link as RouterLink } from "@tanstack/react-router"
import {
  AlertTriangle,
  CalendarClock,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  ClipboardCheck,
  ExternalLink,
  Plus,
  Search,
  Wrench,
  X,
} from "lucide-react"
import { motion, useReducedMotion } from "motion/react"
import { useMemo, useState } from "react"

import {
  AssetsService,
  type InspectionOutcome,
  LifecycleService,
  type OrganizationMemberPublic,
  OrganizationsService,
  type PreventiveIntervalUnit,
  type PreventiveSchedulePublic,
  type WorkOrderPriority,
  type WorkOrderPublic,
  type WorkOrderStatus,
  type WorkOrderUpdate,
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
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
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
import useAuth from "@/hooks/useAuth"
import useCustomToast from "@/hooks/useCustomToast"
import { useEvidenceTarget } from "@/hooks/useEvidenceTarget"
import { cn } from "@/lib/utils"
import { handleError } from "@/utils"

export const Route = createFileRoute("/_layout/maintenance")({
  component: MaintenancePage,
  head: () => ({
    meta: [
      {
        title: "Maintenance & Inspections â€” AssetOrbit",
      },
    ],
  }),
})

const WO_STATUS_BADGE: Record<
  WorkOrderStatus,
  { status: SemanticStatus; label: string }
> = {
  open: { status: "critical", label: "Open" },
  in_progress: { status: "info", label: "In progress" },
  on_hold: { status: "attention", label: "On hold" },
  resolved: { status: "ready", label: "Resolved" },
  verified: { status: "ready", label: "Verified" },
}

const PRIORITY_RANK: Record<WorkOrderPriority, number> = {
  critical: 0,
  high: 1,
  medium: 2,
  low: 3,
}

const PRIORITY_BADGE: Record<WorkOrderPriority, string> = {
  critical: "border-critical-border bg-critical-bg text-critical",
  high: "border-attention-border bg-attention-bg text-attention",
  medium: "border-border bg-muted text-foreground",
  low: "border-border bg-muted/50 text-muted-foreground",
}

function fmtDate(iso?: string | null) {
  if (!iso) return "â€”"
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return "â€”"
  return d.toLocaleDateString(undefined, {
    year: "numeric",
    month: "short",
    day: "numeric",
  })
}

type MaintenanceAction =
  | { kind: "complete"; schedule: PreventiveSchedulePublic; currency?: string }
  | {
      kind: "resolve" | "reopen" | "assign"
      order: WorkOrderPublic
      currency?: string
    }

function AssigneeSelect({
  members,
  value,
  onChange,
}: {
  members: OrganizationMemberPublic[]
  value: string
  onChange: (value: string) => void
}) {
  return (
    <div className="space-y-1.5">
      <Label htmlFor="wo-assignee">Assigned technician</Label>
      <Select value={value} onValueChange={onChange}>
        <SelectTrigger id="wo-assignee">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value="none">Unassigned</SelectItem>
          {members.map((member) => (
            <SelectItem key={member.user_id} value={member.user_id}>
              {member.full_name || member.email}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  )
}

function MaintenancePage() {
  const { activeOrg, canManageStructure } = useOrganization()
  if (!activeOrg) {
    return (
      <EmptyState
        title="No active organization"
        description="Select an organization to manage maintenance, work orders, and inspections."
      />
    )
  }
  return (
    <MaintenanceWorkspace
      key={activeOrg.id}
      activeOrg={activeOrg}
      canManageStructure={canManageStructure}
    />
  )
}

function MaintenanceWorkspace({
  activeOrg,
  canManageStructure,
}: {
  activeOrg: { id: string; name: string; role: string }
  canManageStructure: boolean
}) {
  const queryClient = useQueryClient()
  const { showSuccessToast, showErrorToast } = useCustomToast()
  const reduced = useReducedMotion()

  const orgId = activeOrg.id
  const evidence = useEvidenceTarget()
  const { user } = useAuth()
  const [action, setAction] = useState<MaintenanceAction | null>(null)
  const [reassignment, setReassignment] = useState("none")
  const canExecute =
    activeOrg.role === "admin" ||
    activeOrg.role === "asset_manager" ||
    activeOrg.role === "technician"

  // Filters & view state
  const [woSearch, setWoSearch] = useState("")
  const [woPriorityFilter, setWoPriorityFilter] = useState("all")
  const [woStatusFilter, setWoStatusFilter] = useState("all")
  const [expandedWoId, setExpandedWoId] = useState<string | null>(null)
  const [showCreateWo, setShowCreateWo] = useState(false)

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

  const [woAssignee, setWoAssignee] = useState("none")
  const [woDue, setWoDue] = useState("")
  const [woSla, setWoSla] = useState("")
  const membersQuery = useQuery({
    queryKey: ["org", orgId, "members"],
    queryFn: async () =>
      (await OrganizationsService.listMembers({ path: { org_id: orgId } }))
        .data,
    enabled: canManageStructure,
  })
  const assignees = (membersQuery.data?.data ?? []).filter(
    (member) =>
      member.is_active &&
      ["admin", "asset_manager", "technician"].includes(member.role),
  )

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

  const invalidateReadiness = () => {
    void queryClient.invalidateQueries({
      queryKey: ["org", orgId, "readiness"],
    })
    void queryClient.invalidateQueries({ queryKey: ["org", orgId, "actions"] })
  }

  const invalidateCosts = () => {
    void queryClient.invalidateQueries({
      queryKey: ["org", orgId, "asset-costs"],
    })
    void queryClient.invalidateQueries({
      queryKey: ["org", orgId, "asset-events"],
    })
    void queryClient.invalidateQueries({ queryKey: ["cost-summary", orgId] })
  }

  const createSchedMutation = useMutation({
    mutationFn: async () =>
      LifecycleService.createPreventiveSchedule({
        path: { org_id: orgId },
        body: {
          asset_id: schedAssetId,
          title: schedTitle.trim(),
          interval_unit: schedInterval,
          interval_value: 1,
          next_due_date: new Date(`${schedDueDate}T09:00:00`).toISOString(),
        },
      }),
    onSuccess: () => {
      void queryClient.invalidateQueries({
        queryKey: ["org", orgId, "preventive-schedules"],
      })
      invalidateReadiness()
      setSchedTitle("")
      setSchedDueDate("")
      showSuccessToast("Preventive schedule created")
    },
    onError: handleError.bind(showErrorToast),
  })

  const completeSchedMutation = useMutation({
    mutationFn: async ({
      schedule,
      notes,
      amount,
    }: {
      schedule: PreventiveSchedulePublic
      notes: string
      amount: string
    }) =>
      LifecycleService.completePreventiveSchedule({
        path: { org_id: orgId, schedule_id: schedule.id },
        body: {
          expected_due_date: schedule.next_due_date,
          notes: notes.trim() || null,
          expense_amount: amount || null,
        },
      }),
    onSuccess: () => {
      void queryClient.invalidateQueries({
        queryKey: ["org", orgId, "preventive-schedules"],
      })
      invalidateReadiness()
      invalidateCosts()
      setAction(null)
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
          assigned_to_user_id: woAssignee === "none" ? null : woAssignee,
          due_date: woDue ? new Date(woDue).toISOString() : null,
          sla_deadline: woSla ? new Date(woSla).toISOString() : null,
        },
      }),
    onSuccess: (res) => {
      void queryClient.invalidateQueries({
        queryKey: ["org", orgId, "work-orders"],
      })
      invalidateReadiness()
      setWoTitle("")
      setWoDesc("")
      setWoAssignee("none")
      setWoDue("")
      setWoSla("")
      setShowCreateWo(false)
      showSuccessToast(`Opened ${res.data.wo_number}`)
    },
    onError: handleError.bind(showErrorToast),
  })

  const updateWoStatusMutation = useMutation({
    mutationFn: async ({
      woId,
      status,
      details,
    }: {
      woId: string
      status?: WorkOrderStatus
      details?: WorkOrderUpdate
    }) =>
      LifecycleService.updateWorkOrder({
        path: { org_id: orgId, wo_id: woId },
        body: { status, ...details },
      }),
    onSuccess: (res) => {
      void queryClient.invalidateQueries({
        queryKey: ["org", orgId, "work-orders"],
      })
      void queryClient.invalidateQueries({ queryKey: ["org", orgId, "assets"] })
      invalidateReadiness()
      invalidateCosts()
      setAction(null)
      showSuccessToast(`${res.data.wo_number} updated`)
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
      void queryClient.invalidateQueries({
        queryKey: ["org", orgId, "inspections"],
      })
      invalidateReadiness()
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
              ? "Failed inspection check â€” follow-up required"
              : "Inspection passed",
        },
      }),
    onSuccess: () => {
      void queryClient.invalidateQueries({
        queryKey: ["org", orgId, "inspections"],
      })
      invalidateReadiness()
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
      void queryClient.invalidateQueries({
        queryKey: ["org", orgId, "inspections"],
      })
      void queryClient.invalidateQueries({
        queryKey: ["org", orgId, "work-orders"],
      })
      invalidateReadiness()
      showSuccessToast(`Linked to ${res.data.wo_number}`)
    },
    onError: handleError.bind(showErrorToast),
  })

  const assets = (assetsQuery.data?.data ?? []).filter(
    (a) => a.status !== "retired",
  )
  const assetById = useMemo(
    () => new Map((assetsQuery.data?.data ?? []).map((a) => [a.id, a])),
    [assetsQuery.data],
  )

  const schedules = schedulesQuery.data?.data ?? []
  const workOrders = workOrdersQuery.data?.data ?? []
  const inspections = inspectionsQuery.data?.data ?? []

  const nowMs = Date.now()
  const sevenDaysMs = nowMs + 7 * 24 * 60 * 60 * 1000

  const sortedSchedules = useMemo(() => {
    return [...schedules].sort(
      (a, b) =>
        new Date(a.next_due_date).getTime() -
        new Date(b.next_due_date).getTime(),
    )
  }, [schedules])

  const overdueSchedules = sortedSchedules.filter(
    (s) => s.is_active && new Date(s.next_due_date).getTime() < nowMs,
  )
  const dueSoonSchedules = sortedSchedules.filter((s) => {
    const t = new Date(s.next_due_date).getTime()
    return s.is_active && t >= nowMs && t <= sevenDaysMs
  })

  const openWoCount = workOrders.filter(
    (w) =>
      w.status === "open" ||
      w.status === "in_progress" ||
      w.status === "on_hold",
  ).length
  const criticalOpenWoCount = workOrders.filter(
    (w) =>
      w.priority === "critical" &&
      w.status !== "resolved" &&
      w.status !== "verified",
  ).length
  const failedUnlinkedInspections = inspections.filter(
    (i) => i.outcome === "fail" && !i.linked_work_order_id,
  )

  const filteredWorkOrders = useMemo(() => {
    const q = woSearch.trim().toLowerCase()
    return [...workOrders]
      .filter((wo) => {
        if (woPriorityFilter !== "all" && wo.priority !== woPriorityFilter) {
          return false
        }
        if (woStatusFilter !== "all" && wo.status !== woStatusFilter) {
          return false
        }
        if (!q) return true
        const asset = assetById.get(wo.asset_id)
        return (
          wo.wo_number.toLowerCase().includes(q) ||
          wo.title.toLowerCase().includes(q) ||
          wo.description.toLowerCase().includes(q) ||
          (asset?.asset_code.toLowerCase().includes(q) ?? false) ||
          (asset?.name.toLowerCase().includes(q) ?? false)
        )
      })
      .sort((a, b) => {
        const aClosed =
          a.status === "verified" || a.status === "resolved" ? 1 : 0
        const bClosed =
          b.status === "verified" || b.status === "resolved" ? 1 : 0
        if (aClosed !== bClosed) return aClosed - bClosed
        return PRIORITY_RANK[a.priority] - PRIORITY_RANK[b.priority]
      })
  }, [workOrders, woSearch, woPriorityFilter, woStatusFilter, assetById])

  const hasWoFilters =
    woPriorityFilter !== "all" ||
    woStatusFilter !== "all" ||
    Boolean(woSearch.trim())

  const motionProps = reduced
    ? {}
    : {
        initial: { opacity: 0, y: 6 },
        animate: { opacity: 1, y: 0 },
        transition: { duration: 0.22, ease: [0.22, 1, 0.36, 1] as const },
      }

  return (
    <motion.div className="min-w-0 space-y-5" {...motionProps}>
      <PageHeader
        title="Maintenance & Inspections"
        description={`Corrective work orders, preventive schedules, and inspection findings for ${activeOrg.name}.`}
        actions={
          canExecute ? (
            <Button
              size="sm"
              onClick={() => setShowCreateWo((v) => !v)}
              className="gap-1.5"
            >
              <Plus className="size-4" aria-hidden="true" />
              {showCreateWo ? "Close form" : "Open work order"}
            </Button>
          ) : undefined
        }
      />

      {/* Compact 2-col mobile / 4-col desktop KPI strip */}
      <div className="grid grid-cols-2 gap-2.5 xl:grid-cols-4">
        <div className="rounded-xl border border-border bg-card p-3.5 sm:p-4">
          <div className="flex items-center gap-2 text-xs font-medium text-muted-foreground">
            <Wrench className="size-4 text-primary" aria-hidden="true" />
            <span>Open work orders</span>
          </div>
          <p
            className="mt-2 text-2xl font-bold tabular-nums text-foreground sm:text-[28px]"
            style={{ fontFamily: "var(--font-display)" }}
          >
            {workOrdersQuery.data ? openWoCount : "â€”"}
          </p>
          <p className="mt-0.5 text-[11px] text-muted-foreground tabular-nums">
            {workOrdersQuery.data
              ? `${workOrders.length} total records`
              : "Loadingâ€¦"}
          </p>
        </div>
        <div className="rounded-xl border border-border bg-card p-3.5 sm:p-4">
          <div className="flex items-center gap-2 text-xs font-medium text-muted-foreground">
            <AlertTriangle
              className="size-4 text-critical"
              aria-hidden="true"
            />
            <span>Critical unresolved</span>
          </div>
          <p
            className="mt-2 text-2xl font-bold tabular-nums text-foreground sm:text-[28px]"
            style={{ fontFamily: "var(--font-display)" }}
          >
            {workOrdersQuery.data ? criticalOpenWoCount : "â€”"}
          </p>
          <p className="mt-0.5 text-[11px] text-muted-foreground">
            Open, active, or on hold
          </p>
        </div>
        <div className="rounded-xl border border-border bg-card p-3.5 sm:p-4">
          <div className="flex items-center gap-2 text-xs font-medium text-muted-foreground">
            <CalendarClock
              className="size-4 text-attention"
              aria-hidden="true"
            />
            <span>Overdue schedules</span>
          </div>
          <p
            className="mt-2 text-2xl font-bold tabular-nums text-foreground sm:text-[28px]"
            style={{ fontFamily: "var(--font-display)" }}
          >
            {schedulesQuery.data ? overdueSchedules.length : "â€”"}
          </p>
          <p className="mt-0.5 text-[11px] text-muted-foreground tabular-nums">
            {dueSoonSchedules.length} due within 7 days
          </p>
        </div>
        <div className="rounded-xl border border-border bg-card p-3.5 sm:p-4">
          <div className="flex items-center gap-2 text-xs font-medium text-muted-foreground">
            <ClipboardCheck
              className="size-4 text-critical"
              aria-hidden="true"
            />
            <span>Unlinked failures</span>
          </div>
          <p
            className="mt-2 text-2xl font-bold tabular-nums text-foreground sm:text-[28px]"
            style={{ fontFamily: "var(--font-display)" }}
          >
            {inspectionsQuery.data ? failedUnlinkedInspections.length : "â€”"}
          </p>
          <p className="mt-0.5 text-[11px] text-muted-foreground">
            Failed inspections awaiting WO
          </p>
        </div>
      </div>

      {/* Work order state distribution */}
      {workOrdersQuery.data && workOrders.length > 0 ? (
        <Panel
          title="Work order distribution"
          description="Counts across all returned work order records."
        >
          <Distribution
            segments={[
              {
                label: "Open",
                value: workOrders.filter((w) => w.status === "open").length,
                tone: "critical",
              },
              {
                label: "In progress",
                value: workOrders.filter((w) => w.status === "in_progress")
                  .length,
                tone: "indigo",
              },
              {
                label: "On hold",
                value: workOrders.filter((w) => w.status === "on_hold").length,
                tone: "attention",
              },
              {
                label: "Resolved",
                value: workOrders.filter((w) => w.status === "resolved").length,
                tone: "ready",
              },
              {
                label: "Verified",
                value: workOrders.filter((w) => w.status === "verified").length,
                tone: "neutral",
              },
            ]}
          />
        </Panel>
      ) : null}

      <Dialog
        open={Boolean(action)}
        onOpenChange={(open) => {
          if (!open) setAction(null)
        }}
      >
        {action && (
          <DialogContent>
            <DialogHeader>
              <DialogTitle>
                {action.kind === "complete"
                  ? "Complete preventive maintenance"
                  : action.kind === "resolve"
                    ? "Resolve work order"
                    : action.kind === "reopen"
                      ? "Reopen work order"
                      : "Assign work order"}
              </DialogTitle>
              <DialogDescription>
                {action.kind === "complete"
                  ? action.schedule.title
                  : action.order.title}
              </DialogDescription>
            </DialogHeader>
            <form
              className="space-y-4"
              onSubmit={(event) => {
                event.preventDefault()
                const form = new FormData(event.currentTarget)
                const notes = String(form.get("notes") ?? "")
                const amount = String(form.get("expense") ?? "")
                if (action.kind === "complete") {
                  completeSchedMutation.mutate({
                    schedule: action.schedule,
                    notes,
                    amount,
                  })
                } else if (action.kind === "assign") {
                  updateWoStatusMutation.mutate({
                    woId: action.order.id,
                    details: {
                      assigned_to_user_id:
                        reassignment === "none" ? null : reassignment,
                    },
                  })
                } else if (action.kind === "reopen") {
                  updateWoStatusMutation.mutate({
                    woId: action.order.id,
                    status: "in_progress",
                    details: { reopen_reason: notes },
                  })
                } else {
                  updateWoStatusMutation.mutate({
                    woId: action.order.id,
                    status: "resolved",
                    details: {
                      diagnosis:
                        String(form.get("diagnosis") ?? "").trim() || null,
                      resolution_notes: notes.trim() || null,
                      ...(amount ? { expense_amount: amount } : {}),
                    },
                  })
                }
              }}
            >
              {action.kind === "assign" ? (
                <AssigneeSelect
                  members={assignees}
                  value={reassignment}
                  onChange={setReassignment}
                />
              ) : (
                <>
                  {action.kind === "resolve" && (
                    <div className="space-y-1.5">
                      <Label htmlFor="work-diagnosis">Diagnosis</Label>
                      <textarea
                        rows={3}
                        className="w-full rounded-md border border-input bg-background p-2 text-sm focus-visible:ring-2 focus-visible:ring-ring"
                        id="work-diagnosis"
                        name="diagnosis"
                        maxLength={1000}
                        defaultValue={action.order.diagnosis ?? ""}
                      />
                    </div>
                  )}
                  <div className="space-y-1.5">
                    <Label htmlFor="work-notes">
                      {action.kind === "reopen"
                        ? "Reopening reason"
                        : action.kind === "resolve"
                          ? "Resolution notes"
                          : "Completion notes"}
                    </Label>
                    <textarea
                      rows={3}
                      className="w-full rounded-md border border-input bg-background p-2 text-sm focus-visible:ring-2 focus-visible:ring-ring"
                      id="work-notes"
                      name="notes"
                      maxLength={action.kind === "reopen" ? 500 : 1000}
                      required={action.kind === "reopen"}
                      defaultValue={
                        action.kind === "resolve"
                          ? (action.order.resolution_notes ?? "")
                          : ""
                      }
                    />
                  </div>
                  {action.kind !== "reopen" && (
                    <div className="space-y-1.5">
                      <Label htmlFor="work-expense">
                        Expense ({action.currency || "asset currency"},
                        optional)
                      </Label>
                      <Input
                        id="work-expense"
                        name="expense"
                        type="number"
                        min="0"
                        step="0.01"
                        defaultValue={
                          action.kind === "resolve"
                            ? (action.order.expense_amount ?? "")
                            : ""
                        }
                      />
                    </div>
                  )}
                </>
              )}
              <DialogFooter>
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setAction(null)}
                >
                  Cancel
                </Button>
                <LoadingButton
                  type="submit"
                  loading={
                    completeSchedMutation.isPending ||
                    updateWoStatusMutation.isPending
                  }
                >
                  Save
                </LoadingButton>
              </DialogFooter>
            </form>
          </DialogContent>
        )}
      </Dialog>

      {/* Expandable quick-create Work Order panel */}
      {canExecute && showCreateWo ? (
        <form
          onSubmit={(e) => {
            e.preventDefault()
            if (!woAssetId) return
            createWoMutation.mutate()
          }}
          className="grid gap-3 rounded-xl border border-primary/35 bg-card p-4 sm:grid-cols-2 lg:grid-cols-4 lg:items-end"
        >
          <div className="space-y-1.5">
            <Label htmlFor="wo-asset">Asset</Label>
            <Select value={woAssetId} onValueChange={setWoAssetId}>
              <SelectTrigger id="wo-asset">
                <SelectValue placeholder="Select asset" />
              </SelectTrigger>
              <SelectContent>
                {assets.map((a) => (
                  <SelectItem key={a.id} value={a.id}>
                    {a.asset_code} Â· {a.name}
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
          {canManageStructure && (
            <AssigneeSelect
              members={assignees}
              value={woAssignee}
              onChange={setWoAssignee}
            />
          )}
          <div className="space-y-1.5">
            <Label htmlFor="wo-due">Due date and time</Label>
            <Input
              type="datetime-local"
              id="wo-due"
              value={woDue}
              onChange={(e) => setWoDue(e.target.value)}
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="wo-sla">SLA deadline</Label>
            <Input
              type="datetime-local"
              id="wo-sla"
              value={woSla}
              onChange={(e) => setWoSla(e.target.value)}
            />
          </div>
          <LoadingButton type="submit" loading={createWoMutation.isPending}>
            <Plus className="size-4" aria-hidden="true" />
            Create WO
          </LoadingButton>
        </form>
      ) : null}

      {/* 2:1 desktop layout: Main tabbed queue + Upcoming/Overdue rail */}
      <div className="grid min-w-0 gap-4 lg:grid-cols-12">
        <div className="min-w-0 lg:col-span-8">
          <Tabs defaultValue={evidence.tab} className="space-y-3">
            <TabsList className="h-auto w-full flex-wrap justify-start bg-muted/70 p-1 sm:w-fit">
              <TabsTrigger value="work-orders" className="gap-1.5 text-xs">
                Work orders
                <span className="rounded-full bg-background/80 px-1.5 py-0.5 text-[11px] tabular-nums text-foreground">
                  {workOrders.length}
                </span>
              </TabsTrigger>
              <TabsTrigger value="preventive" className="gap-1.5 text-xs">
                Preventive schedules
                <span className="rounded-full bg-background/80 px-1.5 py-0.5 text-[11px] tabular-nums text-foreground">
                  {schedules.length}
                </span>
              </TabsTrigger>
              <TabsTrigger value="inspections" className="gap-1.5 text-xs">
                Inspections
                <span className="rounded-full bg-background/80 px-1.5 py-0.5 text-[11px] tabular-nums text-foreground">
                  {inspections.length}
                </span>
              </TabsTrigger>
            </TabsList>

            {/* WORK ORDERS */}
            <TabsContent
              value="work-orders"
              className="space-y-3.5 rounded-xl border border-border bg-card p-4 sm:p-5"
            >
              <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center">
                <div className="relative min-w-0 flex-1">
                  <Search
                    className="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground"
                    aria-hidden="true"
                  />
                  <Input
                    value={woSearch}
                    onChange={(e) => setWoSearch(e.target.value)}
                    placeholder="Search WO #, title, or assetâ€¦"
                    aria-label="Search work orders"
                    className="h-9 pl-8 text-xs"
                  />
                </div>
                <Select
                  value={woPriorityFilter}
                  onValueChange={setWoPriorityFilter}
                >
                  <SelectTrigger
                    aria-label="Filter by priority"
                    className="h-9 w-full text-xs sm:w-[140px]"
                  >
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All priorities</SelectItem>
                    <SelectItem value="critical">Critical</SelectItem>
                    <SelectItem value="high">High</SelectItem>
                    <SelectItem value="medium">Medium</SelectItem>
                    <SelectItem value="low">Low</SelectItem>
                  </SelectContent>
                </Select>
                <Select
                  value={woStatusFilter}
                  onValueChange={setWoStatusFilter}
                >
                  <SelectTrigger
                    aria-label="Filter by status"
                    className="h-9 w-full text-xs sm:w-[145px]"
                  >
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All statuses</SelectItem>
                    <SelectItem value="open">Open</SelectItem>
                    <SelectItem value="in_progress">In progress</SelectItem>
                    <SelectItem value="on_hold">On hold</SelectItem>
                    <SelectItem value="resolved">Resolved</SelectItem>
                    <SelectItem value="verified">Verified</SelectItem>
                  </SelectContent>
                </Select>
                {hasWoFilters ? (
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => {
                      setWoSearch("")
                      setWoPriorityFilter("all")
                      setWoStatusFilter("all")
                    }}
                    className="h-9 gap-1 text-xs"
                  >
                    <X className="size-3.5" aria-hidden="true" />
                    Clear
                  </Button>
                ) : null}
              </div>

              <p className="text-xs tabular-nums text-muted-foreground">
                Showing {filteredWorkOrders.length} of {workOrders.length} work
                orders (open critical prioritized first)
              </p>

              {workOrdersQuery.isLoading ? (
                <LoadingPanelSkeleton rows={4} />
              ) : workOrdersQuery.isError ? (
                <ErrorState onRetry={() => void workOrdersQuery.refetch()} />
              ) : filteredWorkOrders.length === 0 ? (
                <EmptyState
                  icon={<Wrench className="size-5" aria-hidden="true" />}
                  title={
                    workOrders.length === 0
                      ? "No work orders yet"
                      : "No matching work orders"
                  }
                  description={
                    workOrders.length === 0
                      ? "Corrective work orders will appear here when created or converted from failed inspections."
                      : "Clear filters to inspect all work orders."
                  }
                />
              ) : (
                <ul className="divide-y divide-border rounded-lg border border-border">
                  {filteredWorkOrders.map((wo) => {
                    const st = WO_STATUS_BADGE[wo.status]
                    const asset = assetById.get(wo.asset_id)
                    const isExpanded = expandedWoId === wo.id
                    const canUpdate =
                      canExecute &&
                      asset?.status !== "retired" &&
                      (canManageStructure ||
                        !wo.assigned_to_user_id ||
                        wo.assigned_to_user_id === user?.id)
                    const assignee = assignees.find(
                      (member) => member.user_id === wo.assigned_to_user_id,
                    )
                    const owner =
                      wo.assigned_to_user_id === user?.id && user
                        ? "Assigned to you"
                        : wo.assigned_to_user_id
                          ? wo.assigned_to_name ||
                            assignee?.full_name ||
                            assignee?.email ||
                            "Assigned technician"
                          : "Unassigned"
                    return (
                      <li
                        key={wo.id}
                        {...evidence.target(
                          `work_order-${wo.asset_id}-${wo.id}`,
                        )}
                        className="data-[evidence=selected]:bg-teal-500/10 data-[evidence=selected]:ring-2 data-[evidence=selected]:ring-inset data-[evidence=selected]:ring-teal-600 min-w-0 p-3.5"
                      >
                        <div className="flex flex-col gap-2">
                          <div className="flex flex-wrap items-start justify-between gap-2">
                            <div className="flex min-w-0 flex-wrap items-center gap-1.5">
                              <span className="orbital-mono whitespace-nowrap rounded border border-border bg-muted/60 px-2 py-0.5 text-[11px] font-semibold text-foreground">
                                {wo.wo_number}
                              </span>
                              <span
                                className={cn(
                                  "rounded-full border px-2 py-0.5 text-[11px] font-semibold capitalize",
                                  PRIORITY_BADGE[wo.priority],
                                )}
                              >
                                {wo.priority}
                              </span>
                              {asset ? (
                                <RouterLink
                                  to="/assets/$assetId"
                                  params={{ assetId: asset.id }}
                                  className="inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline"
                                >
                                  <span className="orbital-mono whitespace-nowrap">
                                    {asset.asset_code}
                                  </span>
                                  <ExternalLink className="size-3" />
                                </RouterLink>
                              ) : null}
                            </div>
                            <StatusBadge status={st.status} label={st.label} />
                          </div>

                          <div>
                            <p className="text-sm font-semibold text-foreground">
                              {wo.title}
                            </p>
                            <p className="mt-0.5 text-xs text-muted-foreground">
                              {asset ? asset.name : "Linked asset"} Â· Created{" "}
                              <span className="tabular-nums">
                                {fmtDate(wo.created_at)}
                              </span>
                            </p>
                            <p className="mt-0.5 text-xs text-muted-foreground">
                              {owner}
                            </p>
                          </div>

                          {isExpanded ? (
                            <div className="rounded-md border border-border/70 bg-muted/25 p-2.5 text-xs leading-relaxed text-foreground">
                              {wo.description ||
                                "No additional description recorded."}
                              {wo.due_date && (
                                <p>
                                  Due {new Date(wo.due_date).toLocaleString()}
                                </p>
                              )}
                              {wo.sla_deadline && (
                                <p>
                                  SLA deadline{" "}
                                  {new Date(wo.sla_deadline).toLocaleString()}
                                </p>
                              )}
                              {wo.diagnosis && (
                                <p>Diagnosis · {wo.diagnosis}</p>
                              )}
                              {wo.resolution_notes && (
                                <p>Resolution · {wo.resolution_notes}</p>
                              )}
                              {wo.expense_amount != null && (
                                <p>
                                  Recorded expense · {wo.currency}{" "}
                                  {wo.expense_amount}
                                </p>
                              )}
                            </div>
                          ) : null}

                          <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
                            <button
                              type="button"
                              aria-expanded={isExpanded}
                              onClick={() =>
                                setExpandedWoId(isExpanded ? null : wo.id)
                              }
                              className="inline-flex min-h-7 items-center gap-1 text-xs font-medium text-muted-foreground hover:text-foreground"
                            >
                              {isExpanded ? (
                                <>
                                  Hide details{" "}
                                  <ChevronUp className="size-3.5" />
                                </>
                              ) : (
                                <>
                                  Details <ChevronDown className="size-3.5" />
                                </>
                              )}
                            </button>

                            {canUpdate ? (
                              <div className="flex flex-wrap items-center gap-1.5">
                                {canManageStructure &&
                                  wo.status !== "verified" && (
                                    <Button
                                      size="sm"
                                      variant="outline"
                                      onClick={() => {
                                        setReassignment(
                                          assignee ? assignee.user_id : "none",
                                        )
                                        setAction({ kind: "assign", order: wo })
                                      }}
                                    >
                                      Assign
                                    </Button>
                                  )}
                                {(wo.status === "resolved" ||
                                  wo.status === "verified") && (
                                  <Button
                                    size="sm"
                                    variant="outline"
                                    onClick={() =>
                                      setAction({ kind: "reopen", order: wo })
                                    }
                                  >
                                    Reopen
                                  </Button>
                                )}
                                {wo.status === "open" ? (
                                  <Button
                                    size="sm"
                                    variant="outline"
                                    className="h-7 text-xs"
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
                                      className="h-7 text-xs"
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
                                      className="h-7 text-xs"
                                      onClick={() =>
                                        setAction({
                                          kind: "resolve",
                                          order: wo,
                                          currency: asset?.currency,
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
                                    className="h-7 text-xs"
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
                                    className="h-7 text-xs"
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
                            ) : null}
                          </div>
                        </div>
                      </li>
                    )
                  })}
                </ul>
              )}
            </TabsContent>

            {/* PREVENTIVE SCHEDULES */}
            <TabsContent
              value="preventive"
              className="space-y-4 rounded-xl border border-border bg-card p-4 sm:p-5"
            >
              {canManageStructure ? (
                <form
                  onSubmit={(e) => {
                    e.preventDefault()
                    if (!schedAssetId || !schedDueDate) return
                    createSchedMutation.mutate()
                  }}
                  className="grid gap-3 rounded-lg border border-border bg-muted/30 p-3.5 sm:grid-cols-2 xl:grid-cols-3 sm:items-end"
                >
                  <div className="space-y-1.5">
                    <Label htmlFor="schedule-asset">Asset</Label>
                    <Select
                      value={schedAssetId}
                      onValueChange={setSchedAssetId}
                    >
                      <SelectTrigger id="schedule-asset">
                        <SelectValue placeholder="Select asset" />
                      </SelectTrigger>
                      <SelectContent>
                        {assets.map((a) => (
                          <SelectItem key={a.id} value={a.id}>
                            {a.asset_code} Â· {a.name}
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
                        <SelectItem value="custom_days">Custom days</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="sched-due">Next due (9 a.m. local)</Label>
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
                    Add
                  </LoadingButton>
                </form>
              ) : null}

              {sortedSchedules.length === 0 ? (
                <EmptyState
                  title="No preventive schedules"
                  description="Add a recurring maintenance schedule to track upcoming and overdue maintenance."
                />
              ) : (
                <ul className="divide-y divide-border rounded-lg border border-border">
                  {sortedSchedules.map((s) => {
                    const dueMs = new Date(s.next_due_date).getTime()
                    const isOverdue = s.is_active && dueMs < nowMs
                    const isDueSoon =
                      s.is_active && dueMs >= nowMs && dueMs <= sevenDaysMs
                    const asset = assetById.get(s.asset_id)
                    return (
                      <li
                        key={s.id}
                        {...evidence.target(
                          `preventive_schedule-${s.asset_id}-${s.id}`,
                        )}
                        className="data-[evidence=selected]:bg-teal-500/10 data-[evidence=selected]:ring-2 data-[evidence=selected]:ring-inset data-[evidence=selected]:ring-teal-600 flex flex-wrap items-center justify-between gap-3 p-3.5"
                      >
                        <div className="min-w-0 space-y-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <p className="text-sm font-semibold text-foreground">
                              {s.title}
                            </p>
                            <StatusBadge
                              status={
                                isOverdue
                                  ? "critical"
                                  : isDueSoon
                                    ? "attention"
                                    : "info"
                              }
                              label={
                                isOverdue
                                  ? "Overdue"
                                  : isDueSoon
                                    ? "Due soon"
                                    : "Scheduled"
                              }
                            />
                          </div>
                          <p className="text-xs text-muted-foreground">
                            {asset ? (
                              <RouterLink
                                to="/assets/$assetId"
                                params={{ assetId: asset.id }}
                                className="font-medium text-primary hover:underline"
                              >
                                {asset.asset_code} Â· {asset.name}
                              </RouterLink>
                            ) : (
                              "â€”"
                            )}{" "}
                            Â· Every {s.interval_value} {s.interval_unit} Â· Due{" "}
                            <span className="orbital-mono text-foreground">
                              {fmtDate(s.next_due_date)}
                            </span>
                          </p>
                        </div>
                        {canExecute &&
                        s.is_active &&
                        asset?.status !== "retired" ? (
                          <Button
                            size="sm"
                            variant="outline"
                            disabled={completeSchedMutation.isPending}
                            onClick={() =>
                              setAction({
                                kind: "complete",
                                schedule: s,
                                currency: asset?.currency,
                              })
                            }
                          >
                            <CheckCircle2
                              className="size-3.5"
                              aria-hidden="true"
                            />
                            Complete occurrence
                          </Button>
                        ) : null}
                      </li>
                    )
                  })}
                </ul>
              )}
            </TabsContent>

            {/* INSPECTIONS */}
            <TabsContent
              value="inspections"
              className="space-y-4 rounded-xl border border-border bg-card p-4 sm:p-5"
            >
              {canExecute ? (
                <form
                  onSubmit={(e) => {
                    e.preventDefault()
                    if (!inspAssetId) return
                    createInspMutation.mutate()
                  }}
                  className="grid gap-3 rounded-lg border border-border bg-muted/30 p-3.5 md:grid-cols-[1.2fr_1.5fr_auto] md:items-end"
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
                            {a.asset_code} Â· {a.name}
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
                    Schedule
                  </LoadingButton>
                </form>
              ) : null}

              {inspections.length === 0 ? (
                <EmptyState
                  title="No inspections recorded"
                  description="Schedule an inspection to record pass/fail findings and convert failures into work orders."
                />
              ) : (
                <ul className="divide-y divide-border rounded-lg border border-border">
                  {inspections.map((insp) => {
                    const asset = assetById.get(insp.asset_id)
                    return (
                      <li
                        key={insp.id}
                        {...evidence.target(
                          `inspection-${insp.asset_id}-${insp.id}`,
                        )}
                        className="data-[evidence=selected]:bg-teal-500/10 data-[evidence=selected]:ring-2 data-[evidence=selected]:ring-inset data-[evidence=selected]:ring-teal-600 flex flex-wrap items-center justify-between gap-3 p-3.5"
                      >
                        <div className="min-w-0 space-y-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <p className="text-sm font-semibold text-foreground">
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
                            {insp.linked_work_order_id ? (
                              <span className="rounded border border-border bg-muted px-2 py-0.5 text-[11px] text-muted-foreground">
                                Linked to WO
                              </span>
                            ) : null}
                          </div>
                          <p className="text-xs text-muted-foreground">
                            {asset ? (
                              <RouterLink
                                to="/assets/$assetId"
                                params={{ assetId: asset.id }}
                                className="font-medium text-primary hover:underline"
                              >
                                {asset.asset_code} Â· {asset.name}
                              </RouterLink>
                            ) : (
                              "â€”"
                            )}
                            {insp.findings ? ` Â· ${insp.findings}` : ""}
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
                            {insp.outcome === "fail" &&
                            !insp.linked_work_order_id ? (
                              <Button
                                size="sm"
                                onClick={() =>
                                  convertInspMutation.mutate(insp.id)
                                }
                              >
                                Convert to WO
                              </Button>
                            ) : null}
                          </div>
                        ) : null}
                      </li>
                    )
                  })}
                </ul>
              )}
            </TabsContent>
          </Tabs>
        </div>

        {/* Right rail: Overdue & upcoming due list (4 cols) */}
        <aside className="min-w-0 space-y-4 lg:col-span-4">
          <Panel
            title="Upcoming & overdue"
            description="Chronological schedule queue."
          >
            {sortedSchedules.length === 0 ? (
              <p className="text-xs text-muted-foreground">
                No active preventive schedules recorded.
              </p>
            ) : (
              <ul className="divide-y divide-border">
                {sortedSchedules.slice(0, 6).map((s) => {
                  const dueMs = new Date(s.next_due_date).getTime()
                  const isOverdue = s.is_active && dueMs < nowMs
                  const asset = assetById.get(s.asset_id)
                  return (
                    <li key={s.id} className="py-2.5 first:pt-0 last:pb-0">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <p className="truncate text-xs font-semibold text-foreground">
                            {s.title}
                          </p>
                          <p className="mt-0.5 truncate text-[11px] text-muted-foreground">
                            {asset
                              ? `${asset.asset_code} Â· ${asset.name}`
                              : "Asset"}
                          </p>
                        </div>
                        <span
                          className={cn(
                            "shrink-0 rounded px-1.5 py-0.5 text-[11px] font-medium tabular-nums",
                            isOverdue
                              ? "bg-critical-bg text-critical"
                              : "bg-muted text-muted-foreground",
                          )}
                        >
                          {fmtDate(s.next_due_date)}
                        </span>
                      </div>
                    </li>
                  )
                })}
              </ul>
            )}
          </Panel>

          <Panel
            title="Unlinked failures"
            description="Failed inspections needing corrective WO."
          >
            {failedUnlinkedInspections.length === 0 ? (
              <p className="text-xs text-muted-foreground">
                All recorded inspection failures are linked to a work order or
                none are open.
              </p>
            ) : (
              <ul className="space-y-2">
                {failedUnlinkedInspections.map((insp) => {
                  const asset = assetById.get(insp.asset_id)
                  return (
                    <li
                      key={insp.id}
                      className="rounded-lg border border-critical-border/60 bg-critical-bg/40 p-2.5 text-xs"
                    >
                      <p className="font-semibold text-foreground">
                        {insp.title}
                      </p>
                      <p className="mt-0.5 text-muted-foreground">
                        {asset
                          ? `${asset.asset_code} Â· ${asset.name}`
                          : "Asset"}
                      </p>
                    </li>
                  )
                })}
              </ul>
            )}
          </Panel>
        </aside>
      </div>
    </motion.div>
  )
}
