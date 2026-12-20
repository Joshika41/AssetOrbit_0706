import {
  createFileRoute,
  Outlet,
  redirect,
  useRouterState,
} from "@tanstack/react-router"

import { Appearance } from "@/components/Common/Appearance"
import { Footer } from "@/components/Common/Footer"
import AppSidebar from "@/components/Sidebar/AppSidebar"
import { Separator } from "@/components/ui/separator"
import {
  SidebarInset,
  SidebarProvider,
  SidebarTrigger,
} from "@/components/ui/sidebar"
import { isLoggedIn } from "@/hooks/useAuth"

export const Route = createFileRoute("/_layout")({
  component: Layout,
  beforeLoad: async () => {
    if (!isLoggedIn()) {
      throw redirect({
        to: "/login",
      })
    }
  },
})

const ROUTE_TITLES: Record<string, string> = {
  "/": "Overview",
  "/items": "Items",
  "/admin": "Admin",
  "/settings": "Settings",
}

function Layout() {
  const pathname = useRouterState({
    select: (state) => state.location.pathname,
  })
  const currentTitle = ROUTE_TITLES[pathname] ?? "Workspace"

  return (
    <SidebarProvider>
      <AppSidebar />
      <SidebarInset className="min-w-0 bg-background">
        <header className="orbital-glass sticky top-0 z-20 flex h-14 shrink-0 items-center justify-between gap-3 border-b px-4 md:px-6">
          <div className="flex min-w-0 items-center gap-2.5">
            <SidebarTrigger
              className="-ml-1 text-muted-foreground hover:text-foreground"
              aria-label="Toggle navigation sidebar"
            />
            <Separator orientation="vertical" className="h-5" />
            <span className="truncate text-sm font-medium text-foreground">
              {currentTitle}
            </span>
          </div>

          <div className="flex items-center gap-2">
            <Appearance />
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6 lg:p-8">
          <div className="orbital-reveal mx-auto max-w-[1440px]">
            <Outlet />
          </div>
        </main>

        <Footer />
      </SidebarInset>
    </SidebarProvider>
  )
}
