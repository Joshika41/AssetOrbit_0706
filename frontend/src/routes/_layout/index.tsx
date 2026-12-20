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
import { OrbitalReadinessGauge, PriorityActionList } from "@/components/Orbital"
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
  const displayName =
    currentUser?.full_name || currentUser?.email || "Authenticated User"

  const quickLinks = [
    {
      title: "Items",
      description: "Browse, create, and manage active workspace records.",
      to: "/items" as const,
      icon: Briefcase,
      show: true,
    },
    {
      title: "User Settings",
      description: "Update your profile, password, and account preferences.",
      to: "/settings" as const,
      icon: Settings,
      show: true,
    },
    {
      title: "Admin",
      description: "Manage workspace users and administrator permissions.",
      to: "/admin" as const,
      icon: Users,
      show: Boolean(currentUser?.is_superuser),
    },
  ].filter((item) => item.show)

  return (
    <div className="space-y-6">
      <PageHeader
        title="Overview"
        description={`Signed in as ${displayName}. Operational readiness and lifecycle insights will populate automatically as asset modules are enabled.`}
        meta={
          <StatusBadge
            status="info"
            label={currentUser?.is_superuser ? "Superuser" : "Active Session"}
          />
        }
        actions={
          <Button asChild variant="outline" size="sm">
            <RouterLink to="/settings">Manage Account</RouterLink>
          </Button>
        }
      />

      {/* Reference-aligned two-column foundation row — real empty states only */}
      <div className="grid gap-5 lg:grid-cols-[1.2fr_1fr]">
        <section
          aria-label="Operational readiness status"
          className="flex flex-col items-center gap-6 rounded-xl border border-border bg-card p-6 orbital-shadow-subtle sm:flex-row sm:items-center"
        >
          <OrbitalReadinessGauge
            score={null}
            emptyMessage="Module not yet enabled"
          />
          <div className="min-w-0 flex-1 space-y-2 text-center sm:text-left">
            <h2
              className="text-lg font-semibold tracking-[-0.01em] text-foreground"
              style={{ fontFamily: "var(--font-display)" }}
            >
              Readiness Intelligence
            </h2>
            <p className="max-w-[44ch] text-sm leading-relaxed text-muted-foreground">
              Readiness data is not yet available. Deterministic scores will be
              computed from real maintenance schedules, inspections, and
              compliance documents once the Asset Registry module is enabled.
            </p>
            <div className="pt-1 flex flex-wrap justify-center gap-2 sm:justify-start">
              <div className="inline-flex items-center gap-2 rounded-lg border border-border bg-muted/50 px-3 py-1.5 text-xs text-muted-foreground">
                <ShieldCheck
                  className="size-3.5 text-accent-teal"
                  aria-hidden="true"
                />
                <span>Session email:</span>
                <span className="orbital-mono font-medium text-foreground">
                  {currentUser?.email ?? "—"}
                </span>
              </div>
            </div>
          </div>
        </section>

        <PriorityActionList
          actions={[]}
          emptyTitle="Action queue not yet enabled"
          emptyDescription="Priority action data is unavailable until maintenance, compliance, and readiness modules are enabled."
        />
      </div>

      {/* Currently implemented workspace routes only */}
      <section aria-label="Available workspace views" className="space-y-3">
        <h2
          className="text-base font-semibold tracking-[-0.01em] text-foreground"
          style={{ fontFamily: "var(--font-display)" }}
        >
          Available Workspace Views
        </h2>
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {quickLinks.map((link) => (
            <RouterLink
              key={link.to}
              to={link.to}
              className="group flex flex-col justify-between rounded-xl border border-border bg-card p-5 orbital-shadow-subtle transition-colors hover:border-primary/50 hover:bg-accent/35 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <div className="space-y-3">
                <div className="flex size-9 items-center justify-center rounded-lg border border-border bg-muted text-foreground transition-colors group-hover:border-primary/40 group-hover:text-primary">
                  <link.icon className="size-4" aria-hidden="true" />
                </div>
                <div>
                  <h3 className="text-[0.9375rem] font-semibold text-foreground">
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
