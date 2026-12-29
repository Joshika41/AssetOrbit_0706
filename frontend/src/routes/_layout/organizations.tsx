import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { createFileRoute } from "@tanstack/react-router"
import { Building2, MapPin, Plus, Users } from "lucide-react"
import { useState } from "react"

import {
  type OrganizationRole,
  OrganizationsService,
  type OrganizationWithRolePublic,
} from "@/client"
import { PageHeader } from "@/components/Common/PageHeader"
import {
  EmptyState,
  ErrorState,
  LoadingPanelSkeleton,
} from "@/components/Common/StateFeedback"
import { StatusBadge } from "@/components/Common/StatusBadge"
import { AssetCategories } from "@/components/Organizations/AssetCategories"
import { ConfirmRemoval } from "@/components/Organizations/ConfirmRemoval"
import { CreateOrgDialog } from "@/components/Organizations/CreateOrgDialog"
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
import { ROLE_LABELS, useOrganization } from "@/contexts/OrganizationContext"
import useCustomToast from "@/hooks/useCustomToast"
import { handleError } from "@/utils"

export const Route = createFileRoute("/_layout/organizations")({
  component: OrganizationsPage,
  head: () => ({
    meta: [
      {
        title: "Organization — AssetOrbit",
      },
    ],
  }),
})

const ALL_ROLES: OrganizationRole[] = [
  "admin",
  "asset_manager",
  "department_manager",
  "technician",
  "auditor",
]

function GeneralTab({
  org,
  isAdmin,
}: {
  org: OrganizationWithRolePublic
  isAdmin: boolean
}) {
  const queryClient = useQueryClient()
  const { showSuccessToast, showErrorToast } = useCustomToast()
  const [name, setName] = useState(org.name)
  const [description, setDescription] = useState(org.description ?? "")

  const mutation = useMutation({
    mutationFn: async () =>
      (
        await OrganizationsService.updateOrganization({
          path: { org_id: org.id },
          body: {
            name: name.trim(),
            description: description.trim() || null,
          },
        })
      ).data,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["myOrganizations"] })
      showSuccessToast("Organization settings updated")
    },
    onError: handleError.bind(showErrorToast),
  })

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault()
        if (!isAdmin) return
        mutation.mutate()
      }}
      className="max-w-lg space-y-5"
    >
      <div className="space-y-1.5">
        <Label htmlFor="org-name">Organization name</Label>
        <Input
          id="org-name"
          value={name}
          onChange={(e) => setName(e.target.value)}
          disabled={!isAdmin}
          required
          minLength={2}
          maxLength={120}
        />
      </div>

      <div className="space-y-1.5">
        <Label htmlFor="org-slug">Workspace slug</Label>
        <Input
          id="org-slug"
          value={org.slug}
          disabled
          className="orbital-mono"
        />
      </div>

      <div className="space-y-1.5">
        <Label htmlFor="org-desc">Description</Label>
        <Input
          id="org-desc"
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          disabled={!isAdmin}
          placeholder="Sector, scope, or site notes"
          maxLength={500}
        />
      </div>

      {isAdmin ? (
        <LoadingButton type="submit" loading={mutation.isPending}>
          Save Changes
        </LoadingButton>
      ) : (
        <p className="text-xs text-muted-foreground">
          Only Organization Administrators can modify organization settings.
        </p>
      )}
    </form>
  )
}

function SitesTab({ orgId, canManage }: { orgId: string; canManage: boolean }) {
  const queryClient = useQueryClient()
  const { showSuccessToast, showErrorToast } = useCustomToast()
  const [name, setName] = useState("")
  const [code, setCode] = useState("")
  const [address, setAddress] = useState("")

  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ["org", orgId, "sites"],
    queryFn: async () =>
      (await OrganizationsService.listSites({ path: { org_id: orgId } })).data,
  })

  const createMutation = useMutation({
    mutationFn: async () =>
      (
        await OrganizationsService.createSite({
          path: { org_id: orgId },
          body: {
            name: name.trim(),
            code: code.trim().toUpperCase(),
            address: address.trim() || null,
          },
        })
      ).data,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["org", orgId, "sites"] })
      setName("")
      setCode("")
      setAddress("")
      showSuccessToast("Site added")
    },
    onError: handleError.bind(showErrorToast),
  })

  const deleteMutation = useMutation({
    mutationFn: async (siteId: string) =>
      OrganizationsService.deleteSite({
        path: { org_id: orgId, site_id: siteId },
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["org", orgId, "sites"] })
      queryClient.invalidateQueries({ queryKey: ["org", orgId, "departments"] })
      showSuccessToast("Site deleted")
    },
    onError: handleError.bind(showErrorToast),
  })

  if (isLoading) return <LoadingPanelSkeleton rows={3} />
  if (isError) return <ErrorState onRetry={() => void refetch()} />

  const sites = data?.data ?? []

  return (
    <div className="space-y-6">
      {canManage ? (
        <form
          onSubmit={(e) => {
            e.preventDefault()
            createMutation.mutate()
          }}
          className="grid gap-3 rounded-lg border border-border bg-muted/30 p-4 sm:grid-cols-[1.2fr_0.7fr_1.4fr_auto] sm:items-end"
        >
          <div className="space-y-1.5">
            <Label htmlFor="site-name">Site name</Label>
            <Input
              id="site-name"
              placeholder="Plant A"
              value={name}
              onChange={(e) => setName(e.target.value)}
              required
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="site-code">Code</Label>
            <Input
              id="site-code"
              placeholder="PLT-A"
              className="orbital-mono"
              value={code}
              onChange={(e) => setCode(e.target.value)}
              required
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="site-address">Address (optional)</Label>
            <Input
              id="site-address"
              placeholder="Campus or street address"
              value={address}
              onChange={(e) => setAddress(e.target.value)}
            />
          </div>
          <LoadingButton type="submit" loading={createMutation.isPending}>
            <Plus className="size-4" aria-hidden="true" />
            Add Site
          </LoadingButton>
        </form>
      ) : null}

      {sites.length === 0 ? (
        <EmptyState
          icon={<MapPin className="size-5" aria-hidden="true" />}
          title="No sites yet"
          description={
            canManage
              ? "Add your first physical site or campus location above."
              : "No sites have been registered for this organization yet."
          }
        />
      ) : (
        <div className="overflow-x-auto rounded-lg border border-border">
          <table className="w-full min-w-[520px] border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-border bg-muted/40 text-xs font-semibold text-muted-foreground">
                <th className="px-4 py-2.5">Name</th>
                <th className="px-4 py-2.5">Code</th>
                <th className="px-4 py-2.5">Address</th>
                {canManage ? (
                  <th className="px-4 py-2.5 text-right">Actions</th>
                ) : null}
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {sites.map((site) => (
                <tr key={site.id}>
                  <td className="px-4 py-3 font-medium text-foreground">
                    {site.name}
                  </td>
                  <td className="px-4 py-3">
                    <span className="orbital-mono rounded border border-border bg-muted/60 px-2 py-0.5 text-xs">
                      {site.code}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-muted-foreground">
                    {site.address ?? "—"}
                  </td>
                  {canManage ? (
                    <td className="px-4 py-3 text-right">
                      <ConfirmRemoval
                        label={`Delete site ${site.name}`}
                        name={site.name}
                        consequence="This removes the site from the organization. Sites referenced by another record cannot be deleted."
                        confirm={() => deleteMutation.mutateAsync(site.id)}
                        disabled={deleteMutation.isPending}
                      />
                    </td>
                  ) : null}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  )
}

function DepartmentsTab({
  orgId,
  canManage,
}: {
  orgId: string
  canManage: boolean
}) {
  const queryClient = useQueryClient()
  const { showSuccessToast, showErrorToast } = useCustomToast()
  const [name, setName] = useState("")
  const [code, setCode] = useState("")
  const [siteId, setSiteId] = useState<string>("none")

  const sitesQuery = useQuery({
    queryKey: ["org", orgId, "sites"],
    queryFn: async () =>
      (await OrganizationsService.listSites({ path: { org_id: orgId } })).data,
  })
  const deptsQuery = useQuery({
    queryKey: ["org", orgId, "departments"],
    queryFn: async () =>
      (await OrganizationsService.listDepartments({ path: { org_id: orgId } }))
        .data,
  })

  const createMutation = useMutation({
    mutationFn: async () =>
      (
        await OrganizationsService.createDepartment({
          path: { org_id: orgId },
          body: {
            name: name.trim(),
            code: code.trim().toUpperCase(),
            site_id: siteId === "none" ? null : siteId,
          },
        })
      ).data,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["org", orgId, "departments"] })
      setName("")
      setCode("")
      setSiteId("none")
      showSuccessToast("Department added")
    },
    onError: handleError.bind(showErrorToast),
  })

  const deleteMutation = useMutation({
    mutationFn: async (deptId: string) =>
      OrganizationsService.deleteDepartment({
        path: { org_id: orgId, department_id: deptId },
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["org", orgId, "departments"] })
      showSuccessToast("Department deleted")
    },
    onError: handleError.bind(showErrorToast),
  })

  if (deptsQuery.isLoading) return <LoadingPanelSkeleton rows={3} />
  if (deptsQuery.isError)
    return <ErrorState onRetry={() => void deptsQuery.refetch()} />

  const sites = sitesQuery.data?.data ?? []
  const siteMap = new Map(sites.map((s) => [s.id, s.name]))
  const departments = deptsQuery.data?.data ?? []

  return (
    <div className="space-y-6">
      {canManage ? (
        <form
          onSubmit={(e) => {
            e.preventDefault()
            createMutation.mutate()
          }}
          className="grid gap-3 rounded-lg border border-border bg-muted/30 p-4 sm:grid-cols-[1.2fr_0.7fr_1.1fr_auto] sm:items-end"
        >
          <div className="space-y-1.5">
            <Label htmlFor="dept-name">Department name</Label>
            <Input
              id="dept-name"
              placeholder="Manufacturing Operations"
              value={name}
              onChange={(e) => setName(e.target.value)}
              required
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="dept-code">Code</Label>
            <Input
              id="dept-code"
              placeholder="MFG"
              className="orbital-mono"
              value={code}
              onChange={(e) => setCode(e.target.value)}
              required
            />
          </div>
          <div className="space-y-1.5">
            <Label>Site (optional)</Label>
            <Select value={siteId} onValueChange={setSiteId}>
              <SelectTrigger>
                <SelectValue placeholder="All sites" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="none">No specific site</SelectItem>
                {sites.map((s) => (
                  <SelectItem key={s.id} value={s.id}>
                    {s.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <LoadingButton type="submit" loading={createMutation.isPending}>
            <Plus className="size-4" aria-hidden="true" />
            Add Department
          </LoadingButton>
        </form>
      ) : null}

      {departments.length === 0 ? (
        <EmptyState
          title="No departments yet"
          description={
            canManage
              ? "Create departments to scope access and organize ownership across sites."
              : "No departments are available for your account yet."
          }
        />
      ) : (
        <div className="overflow-x-auto rounded-lg border border-border">
          <table className="w-full min-w-[520px] border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-border bg-muted/40 text-xs font-semibold text-muted-foreground">
                <th className="px-4 py-2.5">Name</th>
                <th className="px-4 py-2.5">Code</th>
                <th className="px-4 py-2.5">Site</th>
                {canManage ? (
                  <th className="px-4 py-2.5 text-right">Actions</th>
                ) : null}
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {departments.map((dept) => (
                <tr key={dept.id}>
                  <td className="px-4 py-3 font-medium text-foreground">
                    {dept.name}
                  </td>
                  <td className="px-4 py-3">
                    <span className="orbital-mono rounded border border-border bg-muted/60 px-2 py-0.5 text-xs">
                      {dept.code}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-muted-foreground">
                    {dept.site_id ? (siteMap.get(dept.site_id) ?? "—") : "—"}
                  </td>
                  {canManage ? (
                    <td className="px-4 py-3 text-right">
                      <ConfirmRemoval
                        label={`Delete department ${dept.name}`}
                        name={dept.name}
                        consequence="This removes the department from the organization. Departments referenced by another record cannot be deleted."
                        confirm={() => deleteMutation.mutateAsync(dept.id)}
                        disabled={deleteMutation.isPending}
                      />
                    </td>
                  ) : null}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  )
}

function MembersTab({ orgId, isAdmin }: { orgId: string; isAdmin: boolean }) {
  const queryClient = useQueryClient()
  const { showSuccessToast, showErrorToast } = useCustomToast()
  const [email, setEmail] = useState("")
  const [role, setRole] = useState<OrganizationRole>("auditor")
  const [deptId, setDeptId] = useState<string>("none")

  const membersQuery = useQuery({
    queryKey: ["org", orgId, "members"],
    queryFn: async () =>
      (await OrganizationsService.listMembers({ path: { org_id: orgId } }))
        .data,
  })
  const deptsQuery = useQuery({
    queryKey: ["org", orgId, "departments"],
    queryFn: async () =>
      (await OrganizationsService.listDepartments({ path: { org_id: orgId } }))
        .data,
  })

  const addMutation = useMutation({
    mutationFn: async () =>
      (
        await OrganizationsService.addMember({
          path: { org_id: orgId },
          body: {
            email: email.trim(),
            role,
            department_id: deptId === "none" ? null : deptId,
          },
        })
      ).data,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["org", orgId, "members"] })
      setEmail("")
      setRole("auditor")
      setDeptId("none")
      showSuccessToast("Member added to organization")
    },
    onError: handleError.bind(showErrorToast),
  })

  const updateRoleMutation = useMutation({
    mutationFn: async ({
      memberId,
      nextRole,
    }: {
      memberId: string
      nextRole: OrganizationRole
    }) =>
      OrganizationsService.updateMember({
        path: { org_id: orgId, member_id: memberId },
        body: { role: nextRole },
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["org", orgId, "members"] })
      queryClient.invalidateQueries({ queryKey: ["myOrganizations"] })
      showSuccessToast("Member role updated")
    },
    onError: handleError.bind(showErrorToast),
  })

  const removeMutation = useMutation({
    mutationFn: async (memberId: string) =>
      OrganizationsService.removeMember({
        path: { org_id: orgId, member_id: memberId },
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["org", orgId, "members"] })
      showSuccessToast("Member removed")
    },
    onError: handleError.bind(showErrorToast),
  })

  if (membersQuery.isLoading) return <LoadingPanelSkeleton rows={3} />
  if (membersQuery.isError)
    return <ErrorState onRetry={() => void membersQuery.refetch()} />

  const departments = deptsQuery.data?.data ?? []
  const deptMap = new Map(departments.map((d) => [d.id, d.name]))
  const members = membersQuery.data?.data ?? []

  return (
    <div className="space-y-6">
      {isAdmin ? (
        <form
          onSubmit={(e) => {
            e.preventDefault()
            addMutation.mutate()
          }}
          className="grid gap-3 rounded-lg border border-border bg-muted/30 p-4 sm:grid-cols-[1.4fr_0.9fr_1fr_auto] sm:items-end"
        >
          <div className="space-y-1.5">
            <Label htmlFor="member-email">Existing user email</Label>
            <Input
              id="member-email"
              type="email"
              placeholder="colleague@organization.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
            />
          </div>
          <div className="space-y-1.5">
            <Label>Role</Label>
            <Select
              value={role}
              onValueChange={(v) => setRole(v as OrganizationRole)}
            >
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {ALL_ROLES.map((r) => (
                  <SelectItem key={r} value={r}>
                    {ROLE_LABELS[r]}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1.5">
            <Label>Department (optional)</Label>
            <Select value={deptId} onValueChange={setDeptId}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="none">Organization-wide</SelectItem>
                {departments.map((d) => (
                  <SelectItem key={d.id} value={d.id}>
                    {d.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <LoadingButton type="submit" loading={addMutation.isPending}>
            <Plus className="size-4" aria-hidden="true" />
            Add Member
          </LoadingButton>
        </form>
      ) : null}

      {members.length === 0 ? (
        <EmptyState
          icon={<Users className="size-5" aria-hidden="true" />}
          title="No members visible"
          description="No members match your current organization visibility scope."
        />
      ) : (
        <div className="overflow-x-auto rounded-lg border border-border">
          <table className="w-full min-w-[620px] border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-border bg-muted/40 text-xs font-semibold text-muted-foreground">
                <th className="px-4 py-2.5">Member</th>
                <th className="px-4 py-2.5">Role</th>
                <th className="px-4 py-2.5">Department</th>
                {isAdmin ? (
                  <th className="px-4 py-2.5 text-right">Actions</th>
                ) : null}
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {members.map((member) => (
                <tr key={member.id}>
                  <td className="px-4 py-3">
                    <p className="font-medium text-foreground">
                      {member.full_name || "Account User"}
                    </p>
                    <p className="orbital-mono text-xs text-muted-foreground">
                      {member.email}
                    </p>
                  </td>
                  <td className="px-4 py-3">
                    {isAdmin ? (
                      <Select
                        value={member.role}
                        onValueChange={(nextRole) =>
                          updateRoleMutation.mutate({
                            memberId: member.id,
                            nextRole: nextRole as OrganizationRole,
                          })
                        }
                      >
                        <SelectTrigger className="h-8 w-[180px] text-xs">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          {ALL_ROLES.map((r) => (
                            <SelectItem key={r} value={r}>
                              {ROLE_LABELS[r]}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    ) : (
                      <StatusBadge
                        status="info"
                        label={ROLE_LABELS[member.role]}
                      />
                    )}
                  </td>
                  <td className="px-4 py-3 text-muted-foreground">
                    {member.department_id
                      ? (deptMap.get(member.department_id) ?? "—")
                      : "Organization-wide"}
                  </td>
                  {isAdmin ? (
                    <td className="px-4 py-3 text-right">
                      <ConfirmRemoval
                        label={`Remove ${member.email}`}
                        name={member.email}
                        consequence="This revokes the member’s access to this organization. Their user account remains available."
                        confirm={() => removeMutation.mutateAsync(member.id)}
                        disabled={removeMutation.isPending}
                      />
                    </td>
                  ) : null}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  )
}

function OrganizationsPage() {
  const {
    activeOrg,
    isLoading,
    isError,
    refetch,
    isOrgAdmin,
    canManageStructure,
    canViewMembers,
  } = useOrganization()
  const [createOpen, setCreateOpen] = useState(false)

  if (isLoading) {
    return <LoadingPanelSkeleton rows={5} />
  }

  if (isError) {
    return (
      <div className="space-y-6">
        <PageHeader
          title="Organization"
          description="Manage workspaces, sites, departments, and team access."
        />
        <ErrorState
          title="Could not load organizations"
          description="The organization service may be awaiting database migration. Verify backend migrations and retry."
          onRetry={refetch}
        />
      </div>
    )
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title={activeOrg ? activeOrg.name : "Organization"}
        description={
          activeOrg
            ? "Manage workspace settings, sites, departments, and role-based access."
            : "Create or join an organization to configure sites, departments, and roles."
        }
        meta={
          activeOrg ? (
            <StatusBadge status="info" label={ROLE_LABELS[activeOrg.role]} />
          ) : undefined
        }
        actions={
          <Button size="sm" onClick={() => setCreateOpen(true)}>
            <Plus className="size-4" aria-hidden="true" />
            New Organization
          </Button>
        }
      />

      {activeOrg && (
        <div className="ao-org-banner">
          <div className="ao-org-symbol">
            <Building2 className="size-6" />
          </div>
          <div className="min-w-0">
            <h2 className="text-lg font-bold">{activeOrg.name}</h2>
            <p className="text-sm text-muted-foreground">
              {activeOrg.description || activeOrg.slug}
            </p>
          </div>
          <StatusBadge status="info" label={ROLE_LABELS[activeOrg.role]} />
        </div>
      )}
      {!activeOrg ? (
        <EmptyState
          icon={<Building2 className="size-5" aria-hidden="true" />}
          title="No organization yet"
          description="Onboard your first organization to become its Administrator and configure sites, departments, and team roles."
          action={
            <Button onClick={() => setCreateOpen(true)}>
              <Plus className="size-4" aria-hidden="true" />
              Create Organization
            </Button>
          }
        />
      ) : (
        <Tabs key={activeOrg.id} defaultValue="general" className="space-y-4">
          <TabsList className="bg-muted/70 p-1">
            <TabsTrigger value="general" className="rounded-md px-4 text-sm">
              General
            </TabsTrigger>
            <TabsTrigger value="sites" className="rounded-md px-4 text-sm">
              Sites
            </TabsTrigger>
            <TabsTrigger
              value="departments"
              className="rounded-md px-4 text-sm"
            >
              Departments
            </TabsTrigger>
            <TabsTrigger value="categories" className="rounded-md px-4 text-sm">
              Categories
            </TabsTrigger>
            {canViewMembers ? (
              <TabsTrigger value="members" className="rounded-md px-4 text-sm">
                Members & Roles
              </TabsTrigger>
            ) : null}
          </TabsList>

          <TabsContent value="categories">
            <AssetCategories
              orgId={activeOrg.id}
              canManage={canManageStructure}
            />
          </TabsContent>
          <TabsContent
            value="general"
            className="rounded-xl border border-border bg-card p-6 orbital-shadow-subtle"
          >
            <GeneralTab org={activeOrg} isAdmin={isOrgAdmin} />
          </TabsContent>

          <TabsContent
            value="sites"
            className="rounded-xl border border-border bg-card p-6 orbital-shadow-subtle"
          >
            <SitesTab orgId={activeOrg.id} canManage={canManageStructure} />
          </TabsContent>

          <TabsContent
            value="departments"
            className="rounded-xl border border-border bg-card p-6 orbital-shadow-subtle"
          >
            <DepartmentsTab
              orgId={activeOrg.id}
              canManage={canManageStructure}
            />
          </TabsContent>

          {canViewMembers ? (
            <TabsContent
              value="members"
              className="rounded-xl border border-border bg-card p-6 orbital-shadow-subtle"
            >
              <MembersTab orgId={activeOrg.id} isAdmin={isOrgAdmin} />
            </TabsContent>
          ) : null}
        </Tabs>
      )}

      <CreateOrgDialog open={createOpen} onOpenChange={setCreateOpen} />
    </div>
  )
}
