import { Link as RouterLink } from "@tanstack/react-router"
import { Building2, Check, ChevronsUpDown, Plus, Settings2 } from "lucide-react"
import { useState } from "react"

import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import {
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  useSidebar,
} from "@/components/ui/sidebar"
import { ROLE_LABELS, useOrganization } from "@/contexts/OrganizationContext"
import { CreateOrgDialog } from "./CreateOrgDialog"

export function OrgSwitcher() {
  const { isMobile, setOpenMobile } = useSidebar()
  const { organizations, activeOrg, isLoading, selectOrganization } =
    useOrganization()
  const [createOpen, setCreateOpen] = useState(false)

  return (
    <>
      <SidebarMenu>
        <SidebarMenuItem>
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <SidebarMenuButton
                size="lg"
                tooltip={activeOrg?.name ?? "Select Organization"}
                className="rounded-lg border border-sidebar-border bg-sidebar-accent/60 px-2.5 hover:bg-sidebar-accent group-data-[collapsible=icon]:border-transparent group-data-[collapsible=icon]:bg-transparent"
              >
                <span className="flex size-7 shrink-0 items-center justify-center rounded-md border border-sidebar-border bg-sidebar text-[#a5b4fc]">
                  <Building2 className="size-3.5" aria-hidden="true" />
                </span>
                <div className="grid min-w-0 flex-1 text-left leading-tight group-data-[collapsible=icon]:hidden">
                  <span className="truncate text-[0.8125rem] font-semibold text-sidebar-foreground">
                    {isLoading
                      ? "Loading..."
                      : activeOrg
                        ? activeOrg.name
                        : "No organization"}
                  </span>
                  <span className="truncate text-[11px] text-slate-400">
                    {activeOrg
                      ? ROLE_LABELS[activeOrg.role]
                      : "Set up workspace"}
                  </span>
                </div>
                <ChevronsUpDown
                  className="ml-auto size-3.5 shrink-0 text-slate-400 group-data-[collapsible=icon]:hidden"
                  aria-hidden="true"
                />
              </SidebarMenuButton>
            </DropdownMenuTrigger>
            <DropdownMenuContent
              className="w-64 rounded-lg orbital-shadow-overlay"
              side={isMobile ? "bottom" : "right"}
              align="start"
              sideOffset={6}
            >
              <DropdownMenuLabel className="text-[11px] font-semibold uppercase tracking-[0.06em] text-muted-foreground">
                Organizations
              </DropdownMenuLabel>
              {organizations.length === 0 ? (
                <div className="px-2 py-2 text-xs text-muted-foreground">
                  No active memberships yet.
                </div>
              ) : (
                organizations.map((org) => (
                  <DropdownMenuItem
                    key={org.id}
                    onClick={() => {
                      selectOrganization(org.id)
                      if (isMobile) setOpenMobile(false)
                    }}
                    className="flex cursor-pointer items-center justify-between gap-2"
                  >
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium text-foreground">
                        {org.name}
                      </p>
                      <p className="truncate text-[11px] text-muted-foreground">
                        {ROLE_LABELS[org.role]}
                      </p>
                    </div>
                    {activeOrg?.id === org.id ? (
                      <Check
                        className="size-4 shrink-0 text-primary"
                        aria-hidden="true"
                      />
                    ) : null}
                  </DropdownMenuItem>
                ))
              )}
              <DropdownMenuSeparator />
              <DropdownMenuItem
                onClick={() => setCreateOpen(true)}
                className="cursor-pointer"
              >
                <Plus className="size-4" aria-hidden="true" />
                Create organization
              </DropdownMenuItem>
              <RouterLink
                to="/organizations"
                onClick={() => {
                  if (isMobile) setOpenMobile(false)
                }}
              >
                <DropdownMenuItem className="cursor-pointer">
                  <Settings2 className="size-4" aria-hidden="true" />
                  Organization settings
                </DropdownMenuItem>
              </RouterLink>
            </DropdownMenuContent>
          </DropdownMenu>
        </SidebarMenuItem>
      </SidebarMenu>

      <CreateOrgDialog open={createOpen} onOpenChange={setCreateOpen} />
    </>
  )
}
