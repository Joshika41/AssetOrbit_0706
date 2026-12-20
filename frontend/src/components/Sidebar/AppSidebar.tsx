import {
  Activity,
  ArrowLeftRight,
  Building2,
  Cpu,
  DollarSign,
  FileBarChart2,
  History,
  Home,
  ShieldCheck,
  Users,
  Wrench,
} from "lucide-react"

import { SidebarAppearance } from "@/components/Common/Appearance"
import { Logo } from "@/components/Common/Logo"
import { OrgSwitcher } from "@/components/Organizations/OrgSwitcher"
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarHeader,
  SidebarRail,
  SidebarSeparator,
} from "@/components/ui/sidebar"
import useAuth from "@/hooks/useAuth"
import { type Item, Main } from "./Main"
import { User } from "./User"

const baseItems: Item[] = [
  { icon: Home, title: "Overview", path: "/" },
  { icon: Cpu, title: "Assets", path: "/assets" },
  { icon: Activity, title: "Readiness", path: "/readiness" },
  { icon: DollarSign, title: "Costs", path: "/costs" },
  { icon: FileBarChart2, title: "Reports", path: "/reports" },
  { icon: History, title: "Audit", path: "/audit" },
  { icon: Wrench, title: "Maintenance", path: "/maintenance" },
  { icon: ShieldCheck, title: "Compliance", path: "/compliance" },
  { icon: ArrowLeftRight, title: "Transfers", path: "/transfers" },
  { icon: Building2, title: "Organization", path: "/organizations" },
]

export function AppSidebar() {
  const { user: currentUser } = useAuth()

  const items = currentUser?.is_superuser
    ? [...baseItems, { icon: Users, title: "Admin", path: "/admin" }]
    : baseItems

  return (
    <Sidebar collapsible="icon" className="border-r border-sidebar-border">
      <SidebarHeader className="gap-3 border-b border-sidebar-border px-3 py-3 group-data-[collapsible=icon]:items-center group-data-[collapsible=icon]:px-0">
        <div className="px-1 group-data-[collapsible=icon]:px-0">
          <Logo variant="responsive" />
        </div>
        <OrgSwitcher />
      </SidebarHeader>
      <SidebarContent className="py-2">
        <Main items={items} />
      </SidebarContent>
      <SidebarSeparator />
      <SidebarFooter className="gap-1.5 py-2.5">
        <SidebarAppearance />
        <User user={currentUser} />
      </SidebarFooter>
      <SidebarRail />
    </Sidebar>
  )
}

export default AppSidebar
