import type { AssetCriticality, AssetStatus } from "@/client"

const key = "assetorbit.asset-draft"
const lifetimeMs = 30 * 60_000

interface AssetDraft {
  userId: string
  orgId: string
  assetId: string | null
  revision: string | null
  savedAt: number
  criticality: AssetCriticality
  status: AssetStatus
  currency: string
}

function load(): AssetDraft | null {
  try {
    const data: AssetDraft | null = JSON.parse(
      sessionStorage.getItem(key) ?? "null",
    )
    if (
      data &&
      Date.now() - data.savedAt < lifetimeMs &&
      ["low", "medium", "high", "critical"].includes(data.criticality) &&
      ["draft", "active", "in_maintenance", "retired"].includes(data.status) &&
      /^[A-Z]{3}$/.test(data.currency)
    )
      return data
  } catch {
    // Storage can be unavailable when the browser blocks site persistence.
  }
  return null
}

export function getAssetDraft(
  userId: string,
  orgId: string,
  assetId: string | null,
) {
  const draft = load()
  return draft?.userId === userId &&
    draft.orgId === orgId &&
    draft.assetId === assetId
    ? draft
    : null
}

export function saveAssetDraft(draft: Omit<AssetDraft, "savedAt">) {
  try {
    sessionStorage.setItem(
      key,
      JSON.stringify({ ...draft, savedAt: Date.now() }),
    )
  } catch {
    // Saving an asset does not depend on browser storage.
  }
}

export function clearAssetDraft() {
  try {
    sessionStorage.removeItem(key)
  } catch {
    // Storage is optional.
  }
}

export function clearOtherUsersAssetDraft(userId: string) {
  if (load()?.userId !== userId) clearAssetDraft()
}
