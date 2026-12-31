import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { useEffect, useRef, useState } from "react"

import {
  type AssetCriticality,
  type AssetPublic,
  type AssetStatus,
  AssetsService,
  OrganizationsService,
} from "@/client"
import {
  AddAssetCategory,
  useAssetCategories,
} from "@/components/Organizations/AssetCategories"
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
import { useOrganization } from "@/contexts/OrganizationContext"
import useAuth from "@/hooks/useAuth"
import useCustomToast from "@/hooks/useCustomToast"
import {
  clearAssetDraft,
  getAssetDraft,
  saveAssetDraft,
} from "@/lib/assetDraft"
import { handleError } from "@/utils"

interface AssetFormDialogProps {
  orgId: string
  open: boolean
  onOpenChange: (open: boolean) => void
  asset?: AssetPublic | null
}

function toDateInput(iso?: string | null) {
  if (!iso) return ""
  return new Date(iso).toISOString().slice(0, 10)
}

const assetCurrencies = [
  "INR",
  "USD",
  "EUR",
  "GBP",
  "AUD",
  "CAD",
  "CHF",
  "CNY",
  "JPY",
  "SGD",
]

export function AssetFormDialog({
  orgId,
  open,
  onOpenChange,
  asset,
}: AssetFormDialogProps) {
  const isEdit = Boolean(asset)
  const queryClient = useQueryClient()
  const { showSuccessToast, showErrorToast } = useCustomToast()

  const { user } = useAuth()
  const openedAsset = useRef<string | null>(null)
  const expectedUpdatedAt = useRef<string | null>(null)
  const [draftMessage, setDraftMessage] = useState("")
  const { activeOrg, canManageStructure } = useOrganization()

  const [assetCode, setAssetCode] = useState("")
  const [name, setName] = useState("")
  const [description, setDescription] = useState("")
  const [categoryId, setCategoryId] = useState<string>("none")
  const [siteId, setSiteId] = useState<string>("none")
  const [departmentId, setDepartmentId] = useState<string>("none")
  const [manufacturer, setManufacturer] = useState("")
  const [model, setModel] = useState("")
  const [serialNumber, setSerialNumber] = useState("")
  const [purchaseCost, setPurchaseCost] = useState("")
  const [currency, setCurrency] = useState("INR")
  const [acquisitionDate, setAcquisitionDate] = useState("")
  const [installationDate, setInstallationDate] = useState("")
  const [warrantyExpiry, setWarrantyExpiry] = useState("")
  const [criticality, setCriticality] = useState<AssetCriticality>("medium")
  const [status, setStatus] = useState<AssetStatus>("active")

  useEffect(() => {
    if (!open) {
      openedAsset.current = null
      return
    }
    const identity = asset?.id ?? "new"
    if (openedAsset.current === identity) return
    openedAsset.current = identity
    expectedUpdatedAt.current = asset?.updated_at ?? null
    setDraftMessage("")
    if (asset) {
      setAssetCode(asset.asset_code)
      setName(asset.name)
      setDescription(asset.description ?? "")
      setCategoryId(asset.category_id ?? "none")
      setSiteId(asset.site_id ?? "none")
      setDepartmentId(asset.department_id ?? "none")
      setManufacturer(asset.manufacturer ?? "")
      setModel(asset.model ?? "")
      setSerialNumber(asset.serial_number ?? "")
      setCurrency(asset.currency)
      setPurchaseCost(
        asset.purchase_cost !== null && asset.purchase_cost !== undefined
          ? String(asset.purchase_cost)
          : "",
      )
      setAcquisitionDate(toDateInput(asset.acquisition_date))
      setInstallationDate(toDateInput(asset.installation_date))
      setWarrantyExpiry(toDateInput(asset.warranty_expiry))
      setCriticality(asset.criticality)
      setStatus(asset.status)
    } else {
      setAssetCode("")
      setName("")
      setDescription("")
      setCategoryId("none")
      setSiteId("none")
      setDepartmentId("none")
      setManufacturer("")
      setModel("")
      setSerialNumber("")
      setPurchaseCost("")
      setCurrency("INR")
      setAcquisitionDate("")
      setInstallationDate("")
      setWarrantyExpiry("")
      setCriticality("medium")
      setStatus("active")
    }
    const draft = user ? getAssetDraft(user.id, orgId, asset?.id ?? null) : null
    if (draft && draft.revision === expectedUpdatedAt.current) {
      setStatus(draft.status)
      setCriticality(draft.criticality)
      if (!asset) setCurrency(draft.currency)
      setDraftMessage(
        "Restored lifecycle selections. Re-enter text, financial values, and other details you had changed.",
      )
    } else if (draft) {
      setDraftMessage(
        "The asset changed while you were signed out. Review the latest record before editing.",
      )
    }
  }, [asset, open, orgId, user])

  useEffect(() => {
    if (
      !open &&
      canManageStructure &&
      user &&
      getAssetDraft(user.id, orgId, asset?.id ?? null)
    ) {
      onOpenChange(true)
    }
  }, [asset?.id, canManageStructure, onOpenChange, open, orgId, user])

  const closeForm = (nextOpen: boolean) => {
    if (!nextOpen && user && getAssetDraft(user.id, orgId, asset?.id ?? null))
      clearAssetDraft()
    onOpenChange(nextOpen)
  }

  const categoriesQuery = useAssetCategories(orgId, open)
  const sitesQuery = useQuery({
    queryKey: ["org", orgId, "sites"],
    queryFn: async () =>
      (await OrganizationsService.listSites({ path: { org_id: orgId } })).data,
    enabled: open,
  })
  const deptsQuery = useQuery({
    queryKey: ["org", orgId, "departments"],
    queryFn: async () =>
      (await OrganizationsService.listDepartments({ path: { org_id: orgId } }))
        .data,
    enabled: open,
  })

  const mutation = useMutation({
    mutationFn: async () => {
      const payload = {
        asset_code: assetCode.trim().toUpperCase(),
        name: name.trim(),
        description: description.trim() || null,
        category_id: categoryId === "none" ? null : categoryId,
        site_id: siteId === "none" ? null : siteId,
        department_id: departmentId === "none" ? null : departmentId,
        manufacturer: manufacturer.trim() || null,
        model: model.trim() || null,
        serial_number: serialNumber.trim() || null,
        purchase_cost: purchaseCost.trim() ? Number(purchaseCost) : null,
        currency,
        acquisition_date: acquisitionDate
          ? new Date(`${acquisitionDate}T00:00:00Z`).toISOString()
          : null,
        installation_date: installationDate
          ? new Date(`${installationDate}T00:00:00Z`).toISOString()
          : null,
        warranty_expiry: warrantyExpiry
          ? new Date(`${warrantyExpiry}T00:00:00Z`).toISOString()
          : null,
        criticality,
        status,
      }

      if (isEdit && asset) {
        return (
          await AssetsService.updateAsset({
            path: { org_id: orgId, asset_id: asset.id },
            body: {
              ...payload,
              expected_updated_at:
                expectedUpdatedAt.current ?? asset.updated_at,
            },
          })
        ).data
      }

      return (
        await AssetsService.createAsset({
          path: { org_id: orgId },
          body: payload,
        })
      ).data
    },
    onSuccess: (saved) => {
      queryClient.invalidateQueries({ queryKey: ["org", orgId, "assets"] })
      for (const key of [
        "readiness",
        "actions",
        "asset-readiness",
        "orbitgraph",
      ]) {
        void queryClient.invalidateQueries({ queryKey: ["org", orgId, key] })
      }
      if (isEdit && asset) {
        queryClient.invalidateQueries({
          queryKey: ["org", orgId, "asset", asset.id],
        })
        queryClient.invalidateQueries({
          queryKey: ["org", orgId, "asset-events", asset.id],
        })
      }
      showSuccessToast(
        isEdit
          ? `Updated ${saved.asset_code}`
          : `Registered ${saved.asset_code}`,
      )
      closeForm(false)
    },
    onError: handleError.bind(showErrorToast),
  })

  return (
    <Dialog open={open} onOpenChange={closeForm}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-[640px]">
        <DialogHeader>
          <DialogTitle style={{ fontFamily: "var(--font-display)" }}>
            {isEdit ? `Edit ${asset?.asset_code}` : "Register Asset"}
          </DialogTitle>
          <DialogDescription>
            {isEdit
              ? "Update asset specifications, location, or lifecycle state."
              : "Create a permanent Digital Asset Passport scoped to this organization."}
          </DialogDescription>
        </DialogHeader>

        <form
          onSubmit={(e) => {
            e.preventDefault()
            if (user)
              saveAssetDraft({
                userId: user.id,
                orgId,
                assetId: asset?.id ?? null,
                revision: expectedUpdatedAt.current,
                status,
                criticality,
                currency,
              })
            mutation.mutate()
          }}
          className="space-y-4"
        >
          {draftMessage && (
            <p role="status" className="text-sm text-muted-foreground">
              {draftMessage}
            </p>
          )}
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="asset-code">Asset code</Label>
              <Input
                id="asset-code"
                placeholder="AST-CNC-004"
                className="orbital-mono"
                value={assetCode}
                onChange={(e) => setAssetCode(e.target.value)}
                required
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="asset-name">Asset name</Label>
              <Input
                id="asset-name"
                placeholder="5-Axis CNC Machining Center"
                value={name}
                onChange={(e) => setName(e.target.value)}
                required
              />
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-3">
            <div className="space-y-1.5">
              <Label>Category</Label>
              <Select value={categoryId} onValueChange={setCategoryId}>
                <SelectTrigger>
                  <SelectValue placeholder="Select category" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">Uncategorized</SelectItem>
                  {(categoriesQuery.data?.data ?? []).map((c) => (
                    <SelectItem key={c.id} value={c.id}>
                      {c.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              {activeOrg?.id === orgId && canManageStructure && (
                <AddAssetCategory
                  key={orgId}
                  orgId={orgId}
                  onCreated={(category) => setCategoryId(category.id)}
                />
              )}
            </div>
            <div className="space-y-1.5">
              <Label>Site</Label>
              <Select value={siteId} onValueChange={setSiteId}>
                <SelectTrigger>
                  <SelectValue placeholder="Select site" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">Unassigned</SelectItem>
                  {(sitesQuery.data?.data ?? []).map((s) => (
                    <SelectItem key={s.id} value={s.id}>
                      {s.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label>Department</Label>
              <Select value={departmentId} onValueChange={setDepartmentId}>
                <SelectTrigger>
                  <SelectValue placeholder="Select department" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">Unassigned</SelectItem>
                  {(deptsQuery.data?.data ?? []).map((d) => (
                    <SelectItem key={d.id} value={d.id}>
                      {d.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-3">
            <div className="space-y-1.5">
              <Label htmlFor="asset-mfg">Manufacturer</Label>
              <Input
                id="asset-mfg"
                placeholder="Haas Automation"
                value={manufacturer}
                onChange={(e) => setManufacturer(e.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="asset-model">Model</Label>
              <Input
                id="asset-model"
                placeholder="UMC-750"
                value={model}
                onChange={(e) => setModel(e.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="asset-serial">Serial number</Label>
              <Input
                id="asset-serial"
                placeholder="SN-0001"
                className="orbital-mono"
                value={serialNumber}
                onChange={(e) => setSerialNumber(e.target.value)}
              />
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-4">
            <div className="space-y-1.5">
              <Label htmlFor="asset-currency">Asset currency</Label>
              {isEdit ? (
                <Input id="asset-currency" value={currency} readOnly />
              ) : (
                <Select value={currency} onValueChange={setCurrency}>
                  <SelectTrigger id="asset-currency">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {assetCurrencies.map((code) => (
                      <SelectItem key={code} value={code}>
                        {code}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              )}
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="asset-cost">Purchase cost ({currency})</Label>
              <Input
                id="asset-cost"
                type="number"
                min="0"
                step="0.01"
                placeholder="0.00"
                className="orbital-mono"
                value={purchaseCost}
                onChange={(e) => setPurchaseCost(e.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="asset-acq">Acquisition</Label>
              <Input
                id="asset-acq"
                type="date"
                value={acquisitionDate}
                onChange={(e) => setAcquisitionDate(e.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="asset-inst">Installation</Label>
              <Input
                id="asset-inst"
                type="date"
                value={installationDate}
                onChange={(e) => setInstallationDate(e.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="asset-warr">Warranty expiry</Label>
              <Input
                id="asset-warr"
                type="date"
                value={warrantyExpiry}
                onChange={(e) => setWarrantyExpiry(e.target.value)}
              />
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="asset-criticality">Criticality</Label>
              <Select
                value={criticality}
                onValueChange={(v) => setCriticality(v as AssetCriticality)}
              >
                <SelectTrigger id="asset-criticality">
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
            <div className="space-y-1.5">
              <Label>Lifecycle status</Label>
              <Select
                value={status}
                onValueChange={(v) => setStatus(v as AssetStatus)}
                disabled={asset?.status === "retired"}
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="draft">Draft</SelectItem>
                  <SelectItem value="active">Active</SelectItem>
                  <SelectItem value="in_maintenance">In Maintenance</SelectItem>
                  <SelectItem value="retired">Retired</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="asset-desc">Description</Label>
            <Input
              id="asset-desc"
              placeholder="Operational notes or specifications"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
            />
          </div>

          <DialogFooter className="pt-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => closeForm(false)}
              disabled={mutation.isPending}
            >
              Cancel
            </Button>
            <LoadingButton type="submit" loading={mutation.isPending}>
              {isEdit ? "Save Changes" : "Register Asset"}
            </LoadingButton>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
