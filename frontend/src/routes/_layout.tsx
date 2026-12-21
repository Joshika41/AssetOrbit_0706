import {
  createFileRoute,
  Outlet,
  Link as RouterLink,
  redirect,
  useRouterState,
} from "@tanstack/react-router"
import { ChevronRight } from "lucide-react"
import { ScanAssetDialog } from "@/components/Assets/ScanAssetDialog"
import { Appearance } from "@/components/Common/Appearance"
import { Footer } from "@/components/Common/Footer"
import AppSidebar from "@/components/Sidebar/AppSidebar"
import { Separator } from "@/components/ui/separator"
import {
  SidebarInset,
  SidebarProvider,
  SidebarTrigger,
} from "@/components/ui/sidebar"
import { OrganizationProvider } from "@/contexts/OrganizationContext"
import { isLoggedIn } from "@/hooks/useAuth"

export const Route = createFileRoute("/_layout")({
  component: Layout,
  beforeLoad: async ({ location }) => {
    if (!isLoggedIn()) {
      throw redirect({
        to: "/login",
        search: { redirect: location.href },
      })
    }
  },
})

const ROUTE_TITLES: Record<string, string> = {
  "/": "Overview",
  "/assets": "Assets",
  "/readiness": "Readiness Intelligence",
  "/costs": "Lifecycle Costs",
  "/reports": "Reports & Exports",
  "/audit": "Audit Centre",
  "/maintenance": "Maintenance",
  "/compliance": "Compliance",
  "/transfers": "Transfers",
  "/items": "Items",
  "/organizations": "Organization",
  "/admin": "Platform Admin",
  "/settings": "Settings",
}

function Layout() {
  const pathname = useRouterState({
    select: (state) => state.location.pathname,
  })
  const isAssetPassport =
    pathname.startsWith("/assets/") && pathname !== "/assets/"
  const currentTitle = isAssetPassport
    ? "Digital Asset Passport"
    : (ROUTE_TITLES[pathname] ?? "Workspace")
  const isHome = pathname === "/"

  return (
    <OrganizationProvider>
      <SidebarProvider>
        <AppSidebar />
        <SidebarInset className="ao-workspace min-w-0 bg-background">
          <header className="ao-topbar sticky top-0 z-20 flex h-14 shrink-0 items-center justify-between gap-3 border-b border-border px-4 md:px-6">
            <div className="flex min-w-0 items-center gap-2">
              <SidebarTrigger
                className="-ml-1 text-muted-foreground hover:text-foreground"
                aria-label="Toggle navigation sidebar"
              />
              <Separator orientation="vertical" className="h-4" />
              <nav
                aria-label="Breadcrumb"
                className="flex min-w-0 items-center gap-1.5 text-sm"
              >
                {isHome ? (
                  <span className="font-semibold text-foreground">
                    Overview
                  </span>
                ) : (
                  <>
                    <RouterLink
                      to="/"
                      className="text-muted-foreground transition-colors hover:text-foreground"
                    >
                      Overview
                    </RouterLink>
                    <ChevronRight
                      className="size-3.5 shrink-0 text-muted-foreground/70"
                      aria-hidden="true"
                    />
                    <span className="truncate font-semibold text-foreground">
                      {currentTitle}
                    </span>
                  </>
                )}
              </nav>
            </div>

            <div className="flex items-center gap-2">
              <ScanAssetDialog />
              <Appearance />
            </div>
          </header>

          <main className="flex-1 p-4 sm:p-5 lg:px-7 lg:py-6">
            <div className="orbital-reveal mx-auto max-w-[1600px]">
              <Outlet />
            </div>
          </main>

          <Footer />
        </SidebarInset>
      </SidebarProvider>
    </OrganizationProvider>
  )
}
