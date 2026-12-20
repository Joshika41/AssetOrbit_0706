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

const intelligenceItems: Item[] = [
  { icon: Home, title: "Overview", path: "/" },
  { icon: Activity, title: "Readiness", path: "/readiness" },
  { icon: DollarSign, title: "Costs", path: "/costs" },
]

const operationsItems: Item[] = [
  { icon: Cpu, title: "Assets", path: "/assets" },
  { icon: Wrench, title: "Maintenance", path: "/maintenance" },
  { icon: ArrowLeftRight, title: "Transfers", path: "/transfers" },
  { icon: ShieldCheck, title: "Compliance", path: "/compliance" },
]

const governanceItems: Item[] = [
  { icon: FileBarChart2, title: "Reports", path: "/reports" },
  { icon: History, title: "Audit", path: "/audit" },
  { icon: Building2, title: "Organization", path: "/organizations" },
]

export function AppSidebar() {
  const { user: currentUser } = useAuth()

  const govItems = currentUser?.is_superuser
    ? [...governanceItems, { icon: Users, title: "Admin", path: "/admin" }]
    : governanceItems

  return (
    <Sidebar
      collapsible="icon"
      className="border-r border-slate-800/80 bg-[#0B1221] text-slate-100 dark:bg-[#090E1A]"
    >
      <SidebarHeader className="gap-3 border-b border-slate-800/80 px-3 py-3 group-data-[collapsible=icon]:items-center group-data-[collapsible=icon]:px-0">
        <div className="px-1 group-data-[collapsible=icon]:px-0">
          <Logo variant="responsive" />
        </div>
        <OrgSwitcher />
      </SidebarHeader>
      <SidebarContent className="gap-1 py-2">
        <Main items={intelligenceItems} label="Intelligence" />
        <Main items={operationsItems} label="Operations" />
        <Main items={govItems} label="Governance" />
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
