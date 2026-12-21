import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { createFileRoute, Link as RouterLink } from "@tanstack/react-router"
import {
  Calculator,
  DollarSign,
  ExternalLink,
  Save,
  TrendingUp,
} from "lucide-react"
import { motion, useReducedMotion } from "motion/react"
import { useState } from "react"
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts"

import {
  AssetsService,
  type CostScenarioComparisonPublic,
  CostsService,
} from "@/client"
import { PageHeader } from "@/components/Common/PageHeader"
import {
  EmptyState,
  ErrorState,
  LoadingPanelSkeleton,
} from "@/components/Common/StateFeedback"
import {
  ComparisonBars,
  formatMoney,
  Panel,
} from "@/components/Orbital/Intelligence"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { useOrganization } from "@/contexts/OrganizationContext"
import useCustomToast from "@/hooks/useCustomToast"
import { cn } from "@/lib/utils"

export const Route = createFileRoute("/_layout/costs")({
  component: LifecycleCostsPage,
  head: () => ({
    meta: [{ title: "Lifecycle Costs — AssetOrbit" }],
  }),
})

function LifecycleCostsPage() {
  const { activeOrg } = useOrganization()
  if (!activeOrg) {
    return (
      <EmptyState
        title="No organization selected"
        description="Select an organization to view lifecycle cost intelligence."
      />
    )
  }
  return <LifecycleCostsWorkspace key={activeOrg.id} activeOrg={activeOrg} />
}

function LifecycleCostsWorkspace({
  activeOrg,
}: {
  activeOrg: { id: string; name: string; role: string }
}) {
  const activeOrgId = activeOrg.id
  const canSaveScenario =
    activeOrg.role === "admin" || activeOrg.role === "asset_manager"
  const { showSuccessToast, showErrorToast } = useCustomToast()
  const queryClient = useQueryClient()
  const reduced = useReducedMotion()

  const {
    data: summary,
    isLoading,
    isError,
    refetch,
  } = useQuery({
    queryKey: ["cost-summary", activeOrgId],
    queryFn: async () => {
      const res = await CostsService.getOrganizationCostSummary({
        path: { org_id: activeOrgId },
      })
      return res.data
    },
    enabled: Boolean(activeOrgId),
  })

  const { data: scenarios } = useQuery({
    queryKey: ["cost-scenarios", activeOrgId],
    queryFn: async () => {
      const res = await CostsService.listCostScenarios({
        path: { org_id: activeOrgId },
      })
      return res.data
    },
    enabled: Boolean(activeOrgId),
  })

  const { data: assetsData } = useQuery({
    queryKey: ["assets-for-costs", activeOrgId],
    queryFn: async () => {
      const res = await AssetsService.listAssets({
        path: { org_id: activeOrgId },
        query: { limit: 100 },
      })
      return res.data
    },
    enabled: Boolean(activeOrgId),
  })

  // Repair-vs-Replace interactive form state
  const [selectedAssetId, setSelectedAssetId] = useState<string>("")
  const [scenarioName, setScenarioName] = useState("Repair vs Replace Analysis")
  const [years, setYears] = useState("5")
  const [immediateRepair, setImmediateRepair] = useState("3500")
  const [existingAnnualMaint, setExistingAnnualMaint] = useState("1500")
  const [replacementQuote, setReplacementQuote] = useState("18000")
  const [replacementAnnualMaint, setReplacementAnnualMaint] = useState("800")
  const [installationCost, setInstallationCost] = useState("1200")
  const [disposalProceeds, setDisposalProceeds] = useState("500")
  const [comparison, setComparison] =
    useState<CostScenarioComparisonPublic | null>(null)
  const [isStale, setIsStale] = useState(false)

  const effectiveAssetId = selectedAssetId || assetsData?.data?.[0]?.id || ""

  const updateInput = (setter: (v: string) => void) => (nextValue: string) => {
    setter(nextValue)
    if (comparison) setIsStale(true)
  }

  const compareMutation = useMutation({
    mutationFn: async () => {
      const res = await CostsService.compareCostScenario({
        path: { org_id: activeOrgId },
        body: {
          asset_id: effectiveAssetId,
          name: scenarioName,
          analysis_period_years: Number(years) || 5,
          immediate_repair_estimate: immediateRepair || "0",
          existing_annual_maintenance: existingAnnualMaint || "0",
          replacement_quotation: replacementQuote || "0",
          replacement_annual_maintenance: replacementAnnualMaint || "0",
          installation_cost: installationCost || "0",
          disposal_proceeds: disposalProceeds || "0",
        },
      })
      return res.data
    },
    onSuccess: (data) => {
      setComparison(data)
      setIsStale(false)
    },
    onError: (err) =>
      showErrorToast(err instanceof Error ? err.message : "Comparison failed"),
  })

  const saveMutation = useMutation({
    mutationFn: async () => {
      const res = await CostsService.saveCostScenario({
        path: { org_id: activeOrgId },
        body: {
          asset_id: effectiveAssetId,
          name: scenarioName,
          analysis_period_years: Number(years) || 5,
          immediate_repair_estimate: immediateRepair || "0",
          existing_annual_maintenance: existingAnnualMaint || "0",
          replacement_quotation: replacementQuote || "0",
          replacement_annual_maintenance: replacementAnnualMaint || "0",
          installation_cost: installationCost || "0",
          disposal_proceeds: disposalProceeds || "0",
        },
      })
      return res.data
    },
    onSuccess: () => {
      showSuccessToast("Comparison scenario saved")
      void queryClient.invalidateQueries({
        queryKey: ["cost-scenarios", activeOrgId],
      })
    },
    onError: (err) =>
      showErrorToast(err instanceof Error ? err.message : "Save failed"),
  })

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
        title="Lifecycle Cost Intelligence"
        description={`Currency-separated ownership expenditure and undiscounted Repair-vs-Replace comparison for ${activeOrg.name}.`}
      />

      {isLoading ? (
        <LoadingPanelSkeleton rows={4} />
      ) : isError || !summary ? (
        <ErrorState
          title="Unable to load lifecycle costs"
          description="You may not have financial read permissions in this organization."
          onRetry={() => void refetch()}
        />
      ) : (
        <>
          {/* Currency-separated KPI strip */}
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {summary.currency_totals.map((ct) => (
              <div
                key={ct.currency}
                className="flex flex-col justify-between rounded-xl border border-border bg-card p-4 sm:p-5"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="flex items-center gap-2 text-xs font-medium text-muted-foreground">
                    <span className="flex size-8 items-center justify-center rounded-lg border border-primary/25 bg-primary/10 text-primary">
                      <DollarSign className="size-4" aria-hidden="true" />
                    </span>
                    Total recorded ownership ({ct.currency})
                  </span>
                </div>
                <p
                  className="mt-3 text-2xl font-bold tabular-nums tracking-[-0.02em] text-foreground sm:text-[28px]"
                  style={{ fontFamily: "var(--font-display)" }}
                >
                  {formatMoney(ct.total_recorded_ownership, ct.currency)}
                </p>
                <dl className="mt-3 grid grid-cols-2 gap-x-3 gap-y-1 border-t border-border/70 pt-2.5 text-xs">
                  <div className="flex justify-between gap-1 text-muted-foreground">
                    <dt>Acquisition</dt>
                    <dd className="tabular-nums text-foreground">
                      {formatMoney(ct.acquisition_total, ct.currency)}
                    </dd>
                  </div>
                  <div className="flex justify-between gap-1 text-muted-foreground">
                    <dt>Preventive</dt>
                    <dd className="tabular-nums text-foreground">
                      {formatMoney(ct.preventive_total, ct.currency)}
                    </dd>
                  </div>
                  <div className="flex justify-between gap-1 text-muted-foreground">
                    <dt>Corrective</dt>
                    <dd className="tabular-nums text-foreground">
                      {formatMoney(ct.corrective_total, ct.currency)}
                    </dd>
                  </div>
                  <div className="flex justify-between gap-1 text-muted-foreground">
                    <dt>Other</dt>
                    <dd className="tabular-nums text-foreground">
                      {formatMoney(ct.other_total, ct.currency)}
                    </dd>
                  </div>
                </dl>
              </div>
            ))}

            <div className="flex flex-col justify-between rounded-xl border border-border bg-card p-4 sm:p-5">
              <div className="flex items-center gap-2 text-xs font-medium text-muted-foreground">
                <span className="flex size-8 items-center justify-center rounded-lg border border-border bg-muted text-muted-foreground">
                  <TrendingUp className="size-4" aria-hidden="true" />
                </span>
                Data completeness
              </div>
              <p
                className="mt-3 text-2xl font-bold tabular-nums tracking-[-0.02em] text-foreground sm:text-[28px]"
                style={{ fontFamily: "var(--font-display)" }}
              >
                {summary.assets_with_missing_costs}
              </p>
              <p className="mt-1 border-t border-border/70 pt-2.5 text-xs text-muted-foreground">
                Assets with unrecorded acquisition cost (not converted to zero).
              </p>
            </div>
          </div>

          {/* Labelled Recharts expenditure breakdown per currency: Acquisition vs Operational */}
          {summary.currency_totals.map((ct) => {
            const operationalTotal =
              Number(ct.preventive_total) +
              Number(ct.corrective_total) +
              Number(ct.other_total)
            const operationalRows = [
              {
                category: "Preventive",
                amount: Number(ct.preventive_total),
                fill: "var(--accent-teal)",
              },
              {
                category: "Corrective",
                amount: Number(ct.corrective_total),
                fill: "var(--attention)",
              },
              {
                category: "Other",
                amount: Number(ct.other_total),
                fill: "var(--muted-foreground)",
              },
            ]
            return (
              <Panel
                key={ct.currency}
                title={`Expenditure breakdown · ${ct.currency}`}
                description="Acquisition capital separated from recurring operational spend so non-acquisition categories stay readable (no cross-currency conversion)."
              >
                <div className="grid gap-4 lg:grid-cols-12">
                  <div className="flex flex-col justify-between rounded-lg border border-border/80 bg-muted/20 p-4 lg:col-span-4">
                    <div className="space-y-1">
                      <p className="text-xs font-medium text-muted-foreground">
                        Acquisition (capital)
                      </p>
                      <p
                        className="text-2xl font-bold tabular-nums text-foreground"
                        style={{ fontFamily: "var(--font-display)" }}
                      >
                        {formatMoney(ct.acquisition_total, ct.currency)}
                      </p>
                    </div>
                    <div className="mt-4 space-y-1 border-t border-border/70 pt-3">
                      <p className="text-xs font-medium text-muted-foreground">
                        Non-acquisition operational spend
                      </p>
                      <p className="text-lg font-semibold tabular-nums text-foreground">
                        {formatMoney(operationalTotal, ct.currency)}
                      </p>
                    </div>
                  </div>
                  <div className="h-[190px] w-full lg:col-span-8">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart
                        data={operationalRows}
                        layout="vertical"
                        margin={{ top: 4, right: 24, bottom: 4, left: 8 }}
                      >
                        <CartesianGrid
                          strokeDasharray="3 3"
                          horizontal={false}
                          stroke="var(--border)"
                        />
                        <XAxis
                          type="number"
                          tickFormatter={(v) =>
                            formatMoney(Number(v), ct.currency)
                          }
                          tick={{
                            fontSize: 11,
                            fill: "var(--muted-foreground)",
                          }}
                          axisLine={false}
                          tickLine={false}
                        />
                        <YAxis
                          type="category"
                          dataKey="category"
                          width={82}
                          tick={{ fontSize: 12, fill: "var(--foreground)" }}
                          axisLine={false}
                          tickLine={false}
                        />
                        <Tooltip
                          formatter={(val) => [
                            formatMoney(Number(val), ct.currency),
                            "Recorded",
                          ]}
                          contentStyle={{
                            background: "var(--popover)",
                            border: "1px solid var(--border)",
                            borderRadius: 8,
                            color: "var(--foreground)",
                            fontSize: 12,
                          }}
                        />
                        <Bar
                          dataKey="amount"
                          radius={[0, 6, 6, 0]}
                          barSize={24}
                          isAnimationActive={!reduced}
                        >
                          {operationalRows.map((entry) => (
                            <Cell key={entry.category} fill={entry.fill} />
                          ))}
                        </Bar>
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                </div>
              </Panel>
            )
          })}

          {/* Paired Repair-vs-Replace Input (7) & Output (5) */}
          <section className="rounded-xl border border-border bg-card p-5">
            <div className="flex flex-wrap items-start justify-between gap-2 border-b border-border/70 pb-3.5">
              <div>
                <div className="flex items-center gap-2">
                  <Calculator
                    className="size-4 text-primary"
                    aria-hidden="true"
                  />
                  <h2
                    className="text-base font-semibold text-foreground"
                    style={{ fontFamily: "var(--font-display)" }}
                  >
                    Repair-vs-Replace Scenario Engine
                  </h2>
                </div>
                <p className="mt-0.5 text-xs text-muted-foreground">
                  Undiscounted future expenditure comparison. Historical sunk
                  costs are excluded.
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                <Button
                  size="sm"
                  onClick={() => compareMutation.mutate()}
                  disabled={!effectiveAssetId || compareMutation.isPending}
                >
                  {compareMutation.isPending
                    ? "Calculating…"
                    : "Run comparison"}
                </Button>
                {canSaveScenario ? (
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => saveMutation.mutate()}
                    disabled={!effectiveAssetId || saveMutation.isPending}
                  >
                    <Save className="mr-1.5 size-3.5" aria-hidden="true" />
                    Save scenario
                  </Button>
                ) : (
                  <span
                    className="inline-flex items-center rounded-md border border-border bg-muted/50 px-2.5 py-1 text-xs text-muted-foreground"
                    title="Admin or Asset Manager role required to save scenarios"
                  >
                    Read-only role
                  </span>
                )}
              </div>
            </div>

            <div className="mt-4 grid gap-5 lg:grid-cols-12">
              {/* Inputs (7 cols) */}
              <div className="space-y-4 lg:col-span-7">
                <div className="grid gap-3 sm:grid-cols-3">
                  <div className="min-w-0 space-y-1.5 sm:col-span-2">
                    <Label htmlFor="scenario-asset">Asset</Label>
                    <Select
                      value={effectiveAssetId}
                      onValueChange={updateInput(setSelectedAssetId)}
                    >
                      <SelectTrigger
                        id="scenario-asset"
                        className="w-full min-w-0"
                      >
                        <SelectValue placeholder="Select asset" />
                      </SelectTrigger>
                      <SelectContent>
                        {assetsData?.data?.map((a) => (
                          <SelectItem key={a.id} value={a.id}>
                            <span className="orbital-mono mr-1.5 text-[11px]">
                              {a.asset_code}
                            </span>
                            {a.name}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="scenario-years">Horizon (years)</Label>
                    <Input
                      id="scenario-years"
                      type="number"
                      min={1}
                      max={30}
                      value={years}
                      onChange={(e) => updateInput(setYears)(e.target.value)}
                    />
                  </div>
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="scenario-name">Scenario name</Label>
                  <Input
                    id="scenario-name"
                    value={scenarioName}
                    onChange={(e) =>
                      updateInput(setScenarioName)(e.target.value)
                    }
                  />
                </div>

                <div className="grid gap-3 sm:grid-cols-2">
                  <div className="space-y-3 rounded-lg border border-border/80 bg-muted/25 p-3.5">
                    <h3 className="text-xs font-semibold text-foreground">
                      Retain &amp; repair inputs
                    </h3>
                    <div className="space-y-1.5">
                      <Label htmlFor="imm-repair" className="text-xs">
                        Immediate repair estimate
                      </Label>
                      <Input
                        id="imm-repair"
                        type="number"
                        min={0}
                        value={immediateRepair}
                        onChange={(e) =>
                          updateInput(setImmediateRepair)(e.target.value)
                        }
                      />
                    </div>
                    <div className="space-y-1.5">
                      <Label htmlFor="exist-maint" className="text-xs">
                        Annual maintenance
                      </Label>
                      <Input
                        id="exist-maint"
                        type="number"
                        min={0}
                        value={existingAnnualMaint}
                        onChange={(e) =>
                          updateInput(setExistingAnnualMaint)(e.target.value)
                        }
                      />
                    </div>
                  </div>

                  <div className="space-y-3 rounded-lg border border-border/80 bg-muted/25 p-3.5">
                    <h3 className="text-xs font-semibold text-foreground">
                      Replace inputs
                    </h3>
                    <div className="grid grid-cols-2 gap-2">
                      <div className="space-y-1.5">
                        <Label htmlFor="rep-quote" className="text-xs">
                          Quotation
                        </Label>
                        <Input
                          id="rep-quote"
                          type="number"
                          min={0}
                          value={replacementQuote}
                          onChange={(e) =>
                            updateInput(setReplacementQuote)(e.target.value)
                          }
                        />
                      </div>
                      <div className="space-y-1.5">
                        <Label htmlFor="rep-maint" className="text-xs">
                          Annual maint.
                        </Label>
                        <Input
                          id="rep-maint"
                          type="number"
                          min={0}
                          value={replacementAnnualMaint}
                          onChange={(e) =>
                            updateInput(setReplacementAnnualMaint)(
                              e.target.value,
                            )
                          }
                        />
                      </div>
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      <div className="space-y-1.5">
                        <Label htmlFor="install-cost" className="text-xs">
                          Installation cost
                        </Label>
                        <Input
                          id="install-cost"
                          type="number"
                          min={0}
                          value={installationCost}
                          onChange={(e) =>
                            updateInput(setInstallationCost)(e.target.value)
                          }
                        />
                      </div>
                      <div className="space-y-1.5">
                        <Label htmlFor="disposal-proc" className="text-xs">
                          Disposal proceeds
                        </Label>
                        <Input
                          id="disposal-proc"
                          type="number"
                          min={0}
                          value={disposalProceeds}
                          onChange={(e) =>
                            updateInput(setDisposalProceeds)(e.target.value)
                          }
                        />
                      </div>
                    </div>
                  </div>
                </div>
              </div>

              {/* Comparison output panel (5 cols) */}
              <div className="flex flex-col rounded-lg border border-border bg-muted/20 p-4 lg:col-span-5">
                {comparison ? (
                  <div className="flex flex-1 flex-col justify-between gap-4">
                    <div className="space-y-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="text-sm font-semibold text-foreground">
                          Outcome:{" "}
                          <span className="rounded bg-primary/15 px-2 py-0.5 text-xs uppercase text-primary">
                            {comparison.favorable_option}
                          </span>
                        </span>
                        <span className="orbital-mono text-[11px] text-muted-foreground">
                          {comparison.policy_version}
                        </span>
                      </div>

                      {isStale ? (
                        <p className="rounded border border-attention-border bg-attention-bg px-2.5 py-1.5 text-[11px] text-attention">
                          Inputs changed — re-run comparison to refresh totals.
                        </p>
                      ) : null}

                      <p className="text-xs leading-relaxed text-muted-foreground">
                        {comparison.explanation}
                      </p>

                      <ComparisonBars
                        currency={comparison.currency}
                        entries={[
                          {
                            label: "Retain & repair",
                            amount: Number(comparison.retain_total_projected),
                          },
                          {
                            label: "Replace",
                            amount: Number(comparison.replace_total_projected),
                          },
                        ]}
                      />
                    </div>

                    <div className="grid grid-cols-3 gap-2 border-t border-border/70 pt-3 text-xs">
                      <div>
                        <span className="text-muted-foreground">Retain</span>
                        <p className="font-semibold tabular-nums text-foreground">
                          {formatMoney(
                            comparison.retain_total_projected,
                            comparison.currency,
                          )}
                        </p>
                      </div>
                      <div>
                        <span className="text-muted-foreground">Replace</span>
                        <p className="font-semibold tabular-nums text-foreground">
                          {formatMoney(
                            comparison.replace_total_projected,
                            comparison.currency,
                          )}
                        </p>
                      </div>
                      <div>
                        <span className="text-muted-foreground">
                          Difference
                        </span>
                        <p className="font-semibold tabular-nums text-foreground">
                          {formatMoney(
                            comparison.projected_difference,
                            comparison.currency,
                          )}
                        </p>
                      </div>
                    </div>
                  </div>
                ) : (
                  <div className="flex flex-1 flex-col items-center justify-center py-8 text-center">
                    <Calculator
                      className="size-6 text-muted-foreground/70"
                      aria-hidden="true"
                    />
                    <p className="mt-2 text-xs font-medium text-foreground">
                      Ready to compare
                    </p>
                    <p className="mt-1 max-w-[26ch] text-[11px] text-muted-foreground">
                      Adjust inputs and run comparison to view projected totals,
                      difference, and recommendation.
                    </p>
                  </div>
                )}
              </div>
            </div>
          </section>

          {/* Highest-cost assets table */}
          <section className="space-y-3 rounded-xl border border-border bg-card p-4 sm:p-5">
            <div>
              <h2
                className="text-base font-semibold text-foreground"
                style={{ fontFamily: "var(--font-display)" }}
              >
                Highest recorded asset spend
              </h2>
              <p className="text-xs text-muted-foreground">
                Ranked from backend cost summary records. Unrecorded values are
                labelled honestly.
              </p>
            </div>
            {summary.highest_cost_assets.length === 0 ? (
              <p className="text-xs text-muted-foreground">
                No asset cost records found.
              </p>
            ) : (
              <div className="overflow-x-auto rounded-lg border border-border">
                <table className="w-full min-w-[740px] border-collapse text-left text-sm">
                  <thead>
                    <tr className="border-b border-border bg-muted/40 text-xs font-semibold text-muted-foreground">
                      <th className="px-4 py-2.5">Asset</th>
                      <th className="px-4 py-2.5 text-right">Acquisition</th>
                      <th className="px-4 py-2.5 text-right">Preventive</th>
                      <th className="px-4 py-2.5 text-right">Corrective</th>
                      <th className="px-4 py-2.5 text-right">Repairs</th>
                      <th className="px-4 py-2.5 text-right">Total recorded</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {summary.highest_cost_assets.map((row) => (
                      <tr key={row.asset_id} className="hover:bg-accent/25">
                        <td className="px-4 py-3">
                          <RouterLink
                            to="/assets/$assetId"
                            params={{ assetId: row.asset_id }}
                            className="group inline-flex items-center gap-2 font-medium text-foreground hover:text-primary"
                          >
                            <span className="orbital-mono whitespace-nowrap shrink-0 rounded border border-border bg-muted/60 px-2 py-0.5 text-[11px]">
                              {row.asset_code}
                            </span>
                            <span className="truncate">{row.asset_name}</span>
                            <ExternalLink
                              className="size-3 shrink-0 opacity-50 group-hover:opacity-100"
                              aria-hidden="true"
                            />
                          </RouterLink>
                        </td>
                        <td className="whitespace-nowrap px-4 py-3 text-right text-xs tabular-nums text-muted-foreground">
                          {row.acquisition_cost !== null
                            ? formatMoney(row.acquisition_cost, row.currency)
                            : "Not recorded"}
                        </td>
                        <td className="whitespace-nowrap px-4 py-3 text-right text-xs tabular-nums text-foreground">
                          {formatMoney(
                            row.preventive_maintenance_cost,
                            row.currency,
                          )}
                        </td>
                        <td className="whitespace-nowrap px-4 py-3 text-right text-xs tabular-nums text-foreground">
                          {formatMoney(
                            row.corrective_repair_cost,
                            row.currency,
                          )}
                        </td>
                        <td className="px-4 py-3 text-right text-xs tabular-nums text-muted-foreground">
                          {row.repair_frequency}
                        </td>
                        <td className="whitespace-nowrap px-4 py-3 text-right text-xs font-semibold tabular-nums text-foreground">
                          {row.total_recorded_ownership_cost !== null
                            ? formatMoney(
                                row.total_recorded_ownership_cost,
                                row.currency,
                              )
                            : "Not recorded"}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>

          {/* Saved Scenarios */}
          <section className="space-y-3 rounded-xl border border-border bg-card p-4 sm:p-5">
            <h2
              className="text-base font-semibold text-foreground"
              style={{ fontFamily: "var(--font-display)" }}
            >
              Saved comparison scenarios
            </h2>
            {!scenarios || scenarios.length === 0 ? (
              <p className="text-xs text-muted-foreground">
                No saved scenarios yet. Run a comparison above to save one for
                later review.
              </p>
            ) : (
              <ul className="divide-y divide-border rounded-lg border border-border">
                {scenarios.map((s) => (
                  <li
                    key={s.id}
                    className="flex flex-wrap items-center justify-between gap-2 p-3.5 text-sm"
                  >
                    <div>
                      <p className="font-semibold text-foreground">{s.name}</p>
                      <p className="mt-0.5 text-xs tabular-nums text-muted-foreground">
                        {s.analysis_period_years} yr(s) · Retain{" "}
                        {formatMoney(s.retain_total_projected, s.currency)} vs
                        Replace{" "}
                        {formatMoney(s.replace_total_projected, s.currency)}
                      </p>
                    </div>
                    <span
                      className={cn(
                        "rounded-full border px-2.5 py-0.5 text-[11px] font-semibold uppercase",
                        s.favorable_option === "replace"
                          ? "border-primary/35 bg-primary/10 text-primary"
                          : "border-ready-border bg-ready-bg text-ready",
                      )}
                    >
                      {s.favorable_option}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </>
      )}
    </motion.div>
  )
}
