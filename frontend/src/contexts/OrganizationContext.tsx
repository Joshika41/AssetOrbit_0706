import { useQuery, useQueryClient } from "@tanstack/react-query"
import {
  createContext,
  type ReactNode,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react"

import {
  type OrganizationRole,
  OrganizationsService,
  type OrganizationWithRolePublic,
} from "@/client"
import { isLoggedIn } from "@/hooks/useAuth"

const ACTIVE_ORG_STORAGE_KEY = "assetorbit-active-org-id"

export const ROLE_LABELS: Record<OrganizationRole, string> = {
  admin: "Org Admin",
  asset_manager: "Asset Manager",
  technician: "Technician",
  department_manager: "Dept Manager",
  auditor: "Auditor / Viewer",
}

interface OrganizationContextValue {
  organizations: OrganizationWithRolePublic[]
  activeOrg: OrganizationWithRolePublic | null
  isLoading: boolean
  isError: boolean
  refetch: () => void
  selectOrganization: (orgId: string) => void
  isOrgAdmin: boolean
  canManageStructure: boolean
  canViewMembers: boolean
}

const OrganizationContext = createContext<OrganizationContextValue | undefined>(
  undefined,
)

export function OrganizationProvider({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient()
  const [selectedOrgId, setSelectedOrgId] = useState<string | null>(() => {
    try {
      return localStorage.getItem(ACTIVE_ORG_STORAGE_KEY)
    } catch {
      return null
    }
  })

  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ["myOrganizations"],
    queryFn: async () =>
      (await OrganizationsService.listMyOrganizations()).data,
    enabled: isLoggedIn(),
    retry: 1,
  })

  const organizations = data?.data ?? []

  // Strictly verify selected org against active authenticated memberships
  const activeOrg = useMemo(() => {
    if (organizations.length === 0) return null
    const matched = organizations.find((o) => o.id === selectedOrgId)
    return matched ?? organizations[0]
  }, [organizations, selectedOrgId])

  useEffect(() => {
    if (activeOrg && activeOrg.id !== selectedOrgId) {
      setSelectedOrgId(activeOrg.id)
      try {
        localStorage.setItem(ACTIVE_ORG_STORAGE_KEY, activeOrg.id)
      } catch {
        // Ignore storage errors
      }
    } else if (!activeOrg && !isLoading && selectedOrgId) {
      setSelectedOrgId(null)
      try {
        localStorage.removeItem(ACTIVE_ORG_STORAGE_KEY)
      } catch {
        // Ignore storage errors
      }
    }
  }, [activeOrg, isLoading, selectedOrgId])

  const selectOrganization = useCallback(
    (orgId: string) => {
      if (orgId === activeOrg?.id) return
      // Clear org-scoped query cache before switching to prevent stale tenant data
      queryClient.removeQueries({ queryKey: ["org"] })
      setSelectedOrgId(orgId)
      try {
        localStorage.setItem(ACTIVE_ORG_STORAGE_KEY, orgId)
      } catch {
        // Ignore storage errors
      }
      queryClient.invalidateQueries({ queryKey: ["myOrganizations"] })
    },
    [activeOrg?.id, queryClient],
  )

  const role = activeOrg?.role ?? null
  const isOrgAdmin = role === "admin"
  const canManageStructure = role === "admin" || role === "asset_manager"
  const canViewMembers =
    role === "admin" ||
    role === "asset_manager" ||
    role === "department_manager" ||
    role === "auditor"

  const value = useMemo<OrganizationContextValue>(
    () => ({
      organizations,
      activeOrg,
      isLoading,
      isError,
      refetch: () => {
        void refetch()
      },
      selectOrganization,
      isOrgAdmin,
      canManageStructure,
      canViewMembers,
    }),
    [
      organizations,
      activeOrg,
      isLoading,
      isError,
      refetch,
      selectOrganization,
      isOrgAdmin,
      canManageStructure,
      canViewMembers,
    ],
  )

  return (
    <OrganizationContext.Provider value={value}>
      {children}
    </OrganizationContext.Provider>
  )
}

export function useOrganization() {
  const ctx = useContext(OrganizationContext)
  if (!ctx) {
    throw new Error(
      "useOrganization must be used within an OrganizationProvider",
    )
  }
  return ctx
}
