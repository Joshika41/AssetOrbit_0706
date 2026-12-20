import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { createFileRoute, Link as RouterLink } from "@tanstack/react-router"
import { Calculator, DollarSign, Save, TrendingUp } from "lucide-react"
import { useState } from "react"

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

export const Route = createFileRoute("/_layout/costs")({
  component: LifecycleCostsPage,
  head: () => ({
    meta: [{ title: "Lifecycle Costs — AssetOrbit" }],
  }),
})

function LifecycleCostsPage() {
  const { activeOrg } = useOrganization()
  const activeOrgId = activeOrg?.id
  const { showSuccessToast, showErrorToast } = useCustomToast()
  const queryClient = useQueryClient()

  const {
    data: summary,
    isLoading,
    isError,
  } = useQuery({
    queryKey: ["cost-summary", activeOrgId],
    queryFn: async () => {
      const res = await CostsService.getOrganizationCostSummary({
        path: { org_id: activeOrgId! },
      })
      return res.data
    },
    enabled: Boolean(activeOrgId),
  })

  const { data: scenarios } = useQuery({
    queryKey: ["cost-scenarios", activeOrgId],
    queryFn: async () => {
      const res = await CostsService.listCostScenarios({
        path: { org_id: activeOrgId! },
      })
      return res.data
    },
    enabled: Boolean(activeOrgId),
  })

  const { data: assetsData } = useQuery({
    queryKey: ["assets-for-costs", activeOrgId],
    queryFn: async () => {
      const res = await AssetsService.listAssets({
        path: { org_id: activeOrgId! },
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

  const effectiveAssetId = selectedAssetId || assetsData?.data?.[0]?.id || ""

  const compareMutation = useMutation({
    mutationFn: async () => {
      const res = await CostsService.compareCostScenario({
        path: { org_id: activeOrgId! },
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
    },
    onError: (err) =>
      showErrorToast(err instanceof Error ? err.message : "Comparison failed"),
  })

  const saveMutation = useMutation({
    mutationFn: async () => {
      const res = await CostsService.saveCostScenario({
        path: { org_id: activeOrgId! },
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
      queryClient.invalidateQueries({
        queryKey: ["cost-scenarios", activeOrgId],
      })
    },
    onError: (err) =>
      showErrorToast(err instanceof Error ? err.message : "Comparison failed"),
  })

  if (!activeOrgId) {
    return (
      <EmptyState
        title="No organization selected"
        description="Select an organization to view lifecycle cost intelligence."
      />
    )
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Lifecycle Cost Intelligence"
        description="Historical ownership expenditure, currency-separated totals, and deterministic Repair-vs-Replace decision support."
      />

      {isLoading ? (
        <LoadingPanelSkeleton rows={4} />
      ) : isError || !summary ? (
        <ErrorState
          title="Unable to load lifecycle costs"
          description="You may not have financial read permissions in this organization."
        />
      ) : (
        <>
          {/* Currency-separated totals */}
          <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
            {summary.currency_totals.map((ct) => (
              <div
                key={ct.currency}
                className="rounded-xl border border-border/70 bg-card p-5"
              >
                <div className="flex items-center justify-between">
                  <span className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
                    Total Ownership ({ct.currency})
                  </span>
                  <DollarSign className="h-4 w-4 text-primary" />
                </div>
                <p className="mt-2 font-mono text-2xl font-semibold">
                  {formatMoney(ct.total_recorded_ownership, ct.currency)}
                </p>
                <div className="mt-3 grid grid-cols-2 gap-2 text-xs text-muted-foreground">
                  <span>Acquisition: {ct.acquisition_total}</span>
                  <span>Preventive: {ct.preventive_total}</span>
                  <span>Corrective: {ct.corrective_total}</span>
                  <span>Other: {ct.other_total}</span>
                </div>
              </div>
            ))}
            <div className="rounded-xl border border-border/70 bg-card p-5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
                  Data Completeness
                </span>
                <TrendingUp className="h-4 w-4 text-muted-foreground" />
              </div>
              <p className="mt-2 font-mono text-2xl font-semibold">
                {summary.assets_with_missing_costs}
              </p>
              <p className="mt-1 text-xs text-muted-foreground">
                Asset(s) with unrecorded acquisition cost
              </p>
            </div>
          </div>

          {summary.currency_totals.map((ct) => (
            <Panel
              key={ct.currency}
              title={"Recorded expenditure · " + ct.currency}
              description="Currency-specific ownership cost components"
            >
              <ComparisonBars
                currency={ct.currency}
                entries={[
                  {
                    label: "Acquisition",
                    amount: Number(ct.acquisition_total),
                  },
                  { label: "Preventive", amount: Number(ct.preventive_total) },
                  { label: "Corrective", amount: Number(ct.corrective_total) },
                  { label: "Other", amount: Number(ct.other_total) },
                ]}
              />
            </Panel>
          ))}
          {/* Repair-vs-Replace Calculator */}
          <div className="rounded-xl border border-border/70 bg-card p-6">
            <div className="flex items-center gap-2">
              <Calculator className="h-5 w-5 text-primary" />
              <h2 className="text-lg font-semibold">
                Repair-vs-Replace Scenario Engine
              </h2>
            </div>
            <p className="mt-1 text-xs text-muted-foreground">
              Undiscounted future expenditure comparison. Historical sunk costs
              are excluded from future projections.
            </p>

            <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <div className="min-w-0 space-y-1.5">
                <Label>Asset</Label>
                <Select
                  value={effectiveAssetId}
                  onValueChange={setSelectedAssetId}
                >
                  <SelectTrigger className="w-full min-w-0">
                    <SelectValue placeholder="Select asset" />
                  </SelectTrigger>
                  <SelectContent>
                    {assetsData?.data?.map((a) => (
                      <SelectItem key={a.id} value={a.id}>
                        {a.asset_code} — {a.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label>Scenario Name</Label>
                <Input
                  value={scenarioName}
                  onChange={(e) => setScenarioName(e.target.value)}
                />
              </div>
              <div className="space-y-1.5">
                <Label>Analysis Period (Years)</Label>
                <Input
                  type="number"
                  min={1}
                  max={30}
                  value={years}
                  onChange={(e) => setYears(e.target.value)}
                />
              </div>
              <div className="space-y-1.5">
                <Label>Immediate Repair Estimate</Label>
                <Input
                  type="number"
                  min={0}
                  value={immediateRepair}
                  onChange={(e) => setImmediateRepair(e.target.value)}
                />
              </div>
              <div className="space-y-1.5">
                <Label>Existing Annual Maintenance</Label>
                <Input
                  type="number"
                  min={0}
                  value={existingAnnualMaint}
                  onChange={(e) => setExistingAnnualMaint(e.target.value)}
                />
              </div>
              <div className="space-y-1.5">
                <Label>Replacement Quotation</Label>
                <Input
                  type="number"
                  min={0}
                  value={replacementQuote}
                  onChange={(e) => setReplacementQuote(e.target.value)}
                />
              </div>
              <div className="space-y-1.5">
                <Label>Replacement Annual Maint.</Label>
                <Input
                  type="number"
                  min={0}
                  value={replacementAnnualMaint}
                  onChange={(e) => setReplacementAnnualMaint(e.target.value)}
                />
              </div>
              <div className="space-y-1.5">
                <Label>Installation / Disposal Net</Label>
                <div className="flex gap-2">
                  <Input
                    type="number"
                    min={0}
                    placeholder="Install"
                    value={installationCost}
                    onChange={(e) => setInstallationCost(e.target.value)}
                  />
                  <Input
                    type="number"
                    min={0}
                    placeholder="Disposal"
                    value={disposalProceeds}
                    onChange={(e) => setDisposalProceeds(e.target.value)}
                  />
                </div>
              </div>
            </div>

            <div className="mt-4 flex flex-wrap gap-2">
              <Button
                onClick={() => compareMutation.mutate()}
                disabled={!effectiveAssetId || compareMutation.isPending}
              >
                Run Comparison
              </Button>
              <Button
                variant="outline"
                onClick={() => saveMutation.mutate()}
                disabled={!effectiveAssetId || saveMutation.isPending}
              >
                <Save className="mr-1.5 h-4 w-4" />
                Save Scenario
              </Button>
            </div>

            {comparison && (
              <div className="mt-5 rounded-lg border border-border/70 bg-muted/30 p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-sm font-semibold">
                    Outcome:{" "}
                    <span className="uppercase text-primary">
                      {comparison.favorable_option}
                    </span>
                  </span>
                  <span className="font-mono text-xs text-muted-foreground">
                    {comparison.policy_version}
                  </span>
                </div>
                <p className="mt-1 mb-4 text-sm">{comparison.explanation}</p>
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
                <div className="mt-3 grid gap-3 sm:grid-cols-3 text-sm">
                  <div>
                    <span className="text-xs text-muted-foreground">
                      Retain & Repair
                    </span>
                    <p className="font-mono font-semibold">
                      {formatMoney(
                        comparison.retain_total_projected,
                        comparison.currency,
                      )}
                    </p>
                  </div>
                  <div>
                    <span className="text-xs text-muted-foreground">
                      Replace
                    </span>
                    <p className="font-mono font-semibold">
                      {formatMoney(
                        comparison.replace_total_projected,
                        comparison.currency,
                      )}
                    </p>
                  </div>
                  <div>
                    <span className="text-xs text-muted-foreground">
                      Difference
                    </span>
                    <p className="font-mono font-semibold">
                      {formatMoney(
                        comparison.projected_difference,
                        comparison.currency,
                      )}
                    </p>
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* Highest-cost assets */}
          <div className="rounded-xl border border-border/70 bg-card p-6">
            <h2 className="text-lg font-semibold">
              Highest-Maintenance-Cost Assets
            </h2>
            {summary.highest_cost_assets.length === 0 ? (
              <p className="mt-2 text-sm text-muted-foreground">
                No asset cost records found.
              </p>
            ) : (
              <div className="mt-4 overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="border-b border-border/70 text-xs uppercase text-muted-foreground">
                    <tr>
                      <th className="py-2 pr-4">Asset</th>
                      <th className="py-2 pr-4">Acquisition</th>
                      <th className="py-2 pr-4">Preventive</th>
                      <th className="py-2 pr-4">Corrective</th>
                      <th className="py-2 pr-4">Repairs</th>
                      <th className="py-2">Total Recorded</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border/50">
                    {summary.highest_cost_assets.map((row) => (
                      <tr key={row.asset_id}>
                        <td className="py-2.5 pr-4">
                          <RouterLink
                            to="/assets/$assetId"
                            params={{ assetId: row.asset_id }}
                            className="font-medium text-primary hover:underline"
                          >
                            {row.asset_code} — {row.asset_name}
                          </RouterLink>
                        </td>
                        <td className="py-2.5 pr-4 font-mono">
                          {row.acquisition_cost !== null
                            ? `${row.currency} ${row.acquisition_cost}`
                            : "Unrecorded"}
                        </td>
                        <td className="py-2.5 pr-4 font-mono">
                          {row.currency} {row.preventive_maintenance_cost}
                        </td>
                        <td className="py-2.5 pr-4 font-mono">
                          {row.currency} {row.corrective_repair_cost}
                        </td>
                        <td className="py-2.5 pr-4 font-mono">
                          {row.repair_frequency}
                        </td>
                        <td className="py-2.5 font-mono font-medium">
                          {row.total_recorded_ownership_cost !== null
                            ? `${row.currency} ${row.total_recorded_ownership_cost}`
                            : "—"}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          {/* Saved Scenarios */}
          <div className="rounded-xl border border-border/70 bg-card p-6">
            <h2 className="text-lg font-semibold">
              Saved Comparison Scenarios
            </h2>
            {!scenarios || scenarios.length === 0 ? (
              <p className="mt-2 text-sm text-muted-foreground">
                No saved scenarios yet.
              </p>
            ) : (
              <div className="mt-4 space-y-2">
                {scenarios.map((s) => (
                  <div
                    key={s.id}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border/60 p-3 text-sm"
                  >
                    <div>
                      <p className="font-medium">{s.name}</p>
                      <p className="text-xs text-muted-foreground">
                        {s.analysis_period_years} yr(s) · Retain {s.currency}{" "}
                        {s.retain_total_projected} vs Replace {s.currency}{" "}
                        {s.replace_total_projected}
                      </p>
                    </div>
                    <span className="rounded-md bg-muted px-2.5 py-1 font-mono text-xs uppercase">
                      {s.favorable_option}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </>
      )}
    </div>
  )
}
