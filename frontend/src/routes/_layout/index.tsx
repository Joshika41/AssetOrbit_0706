import { createFileRoute, Link as RouterLink } from "@tanstack/react-router"
import {
  ArrowRight,
  Briefcase,
  Settings,
  ShieldCheck,
  Users,
} from "lucide-react"

import { PageHeader } from "@/components/Common/PageHeader"
import { StatusBadge } from "@/components/Common/StatusBadge"
import { Button } from "@/components/ui/button"
import useAuth from "@/hooks/useAuth"

export const Route = createFileRoute("/_layout/")({
  component: Dashboard,
  head: () => ({
    meta: [
      {
        title: "Overview — AssetOrbit",
      },
    ],
  }),
})

function Dashboard() {
  const { user: currentUser } = useAuth()
  const displayName = currentUser?.full_name || currentUser?.email || "Operator"

  const quickLinks = [
    {
      title: "Items",
      description: "Browse and manage existing workspace records.",
      to: "/items" as const,
      icon: Briefcase,
      show: true,
    },
    {
      title: "User Settings",
      description: "Manage your profile, password, and account preferences.",
      to: "/settings" as const,
      icon: Settings,
      show: true,
    },
    {
      title: "User Administration",
      description: "Manage accounts and superuser access permissions.",
      to: "/admin" as const,
      icon: Users,
      show: Boolean(currentUser?.is_superuser),
    },
  ].filter((item) => item.show)

  return (
    <div className="space-y-6">
      <PageHeader
        title={`Welcome back, ${displayName}`}
        description="Your AssetOrbit workspace shell is ready. Only active, implemented modules are shown below—asset registry, maintenance, compliance, and readiness modules will appear as they are delivered."
        meta={
          <StatusBadge
            status="info"
            label={currentUser?.is_superuser ? "Superuser" : "Active Session"}
          />
        }
      />

      {/* Current session summary (real authenticated data only) */}
      <section
        aria-label="Account summary"
        className="rounded-xl border border-border bg-card p-5 orbital-shadow-subtle sm:p-6"
      >
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-3">
            <div className="flex size-10 shrink-0 items-center justify-center rounded-lg border border-border bg-muted text-primary">
              <ShieldCheck className="size-5" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <h2
                className="text-base font-semibold text-foreground"
                style={{ fontFamily: "var(--font-display)" }}
              >
                Authenticated Workspace Session
              </h2>
              <p className="mt-0.5 truncate text-sm text-muted-foreground">
                Signed in as{" "}
                <span className="orbital-mono text-foreground">
                  {currentUser?.email ?? "—"}
                </span>
              </p>
            </div>
          </div>

          <Button asChild variant="outline" size="sm">
            <RouterLink to="/settings">Manage Account</RouterLink>
          </Button>
        </div>
      </section>

      {/* Active workspace navigation — implemented routes only */}
      <section aria-label="Available modules" className="space-y-3">
        <h2
          className="text-lg font-semibold tracking-[-0.01em] text-foreground"
          style={{ fontFamily: "var(--font-display)" }}
        >
          Available Workspace Views
        </h2>
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {quickLinks.map((link) => (
            <RouterLink
              key={link.to}
              to={link.to}
              className="group flex flex-col justify-between rounded-xl border border-border bg-card p-5 transition-colors hover:border-primary/50 hover:bg-accent/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <div className="space-y-3">
                <div className="flex size-9 items-center justify-center rounded-lg border border-border bg-muted text-foreground transition-colors group-hover:border-primary/40 group-hover:text-primary">
                  <link.icon className="size-4" aria-hidden="true" />
                </div>
                <div>
                  <h3
                    className="text-[0.9375rem] font-semibold text-foreground"
                    style={{ fontFamily: "var(--font-sans)" }}
                  >
                    {link.title}
                  </h3>
                  <p className="mt-1 text-sm text-muted-foreground">
                    {link.description}
                  </p>
                </div>
              </div>
              <span className="mt-5 inline-flex items-center gap-1.5 text-xs font-semibold text-primary">
                Open {link.title}
                <ArrowRight
                  className="size-3.5 transition-transform group-hover:translate-x-0.5"
                  aria-hidden="true"
                />
              </span>
            </RouterLink>
          ))}
        </div>
      </section>
    </div>
  )
}
