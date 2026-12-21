import { createFileRoute } from "@tanstack/react-router"
import { Monitor, Moon, Sun } from "lucide-react"

import { PageHeader } from "@/components/Common/PageHeader"
import { useTheme } from "@/components/theme-provider"
import ChangePassword from "@/components/UserSettings/ChangePassword"
import DeleteAccount from "@/components/UserSettings/DeleteAccount"
import UserInformation from "@/components/UserSettings/UserInformation"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import useAuth from "@/hooks/useAuth"
import { cn } from "@/lib/utils"

function AppearanceSettings() {
  const { theme, setTheme } = useTheme()
  const options = [
    {
      value: "dark" as const,
      label: "Dark",
      description: "Midnight telemetry surfaces for low-light operations.",
      Icon: Moon,
    },
    {
      value: "light" as const,
      label: "Light",
      description: "Porcelain daylight surfaces for bright workspaces.",
      Icon: Sun,
    },
    {
      value: "system" as const,
      label: "System",
      description: "Match your operating system appearance automatically.",
      Icon: Monitor,
    },
  ]
  return (
    <div className="space-y-4">
      <div>
        <h2 className="text-base font-semibold text-foreground">Appearance</h2>
        <p className="mt-1 text-xs text-muted-foreground">
          Choose how AssetOrbit renders on this device. Saved locally without
          storing account or asset data.
        </p>
      </div>
      <div className="grid gap-3 sm:grid-cols-3">
        {options.map(({ value, label, description, Icon }) => {
          const isSelected = theme === value
          return (
            <button
              key={value}
              type="button"
              aria-pressed={isSelected}
              onClick={() => setTheme(value)}
              className={cn(
                "flex flex-col items-start gap-2 rounded-xl border p-4 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                isSelected
                  ? "border-primary bg-primary/[0.06] ring-1 ring-primary/35"
                  : "border-border bg-card hover:border-primary/45",
              )}
            >
              <span className="flex size-9 items-center justify-center rounded-lg border border-border bg-muted text-foreground">
                <Icon className="size-4" aria-hidden="true" />
              </span>
              <span className="text-sm font-semibold text-foreground">
                {label}
              </span>
              <span className="text-xs leading-relaxed text-muted-foreground">
                {description}
              </span>
            </button>
          )
        })}
      </div>
    </div>
  )
}

const tabsConfig = [
  { value: "my-profile", title: "My profile", component: UserInformation },
  { value: "password", title: "Password", component: ChangePassword },
  { value: "appearance", title: "Appearance", component: AppearanceSettings },
  { value: "danger-zone", title: "Danger zone", component: DeleteAccount },
]

export const Route = createFileRoute("/_layout/settings")({
  component: UserSettings,
  head: () => ({
    meta: [
      {
        title: "Settings — AssetOrbit",
      },
    ],
  }),
})

function UserSettings() {
  const { user: currentUser } = useAuth()
  const finalTabs = tabsConfig

  if (!currentUser) {
    return null
  }

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="User Settings"
        description="Manage your account profile, security, appearance, and account lifecycle."
      />

      <Tabs defaultValue="my-profile" className="space-y-4">
        <TabsList className="h-auto w-full flex-wrap justify-start bg-muted/70 p-1 sm:w-fit">
          {finalTabs.map((tab) => (
            <TabsTrigger
              key={tab.value}
              value={tab.value}
              className="rounded-md px-4 text-sm font-medium"
            >
              {tab.title}
            </TabsTrigger>
          ))}
        </TabsList>
        {finalTabs.map((tab) => (
          <TabsContent
            key={tab.value}
            value={tab.value}
            className="rounded-xl border border-border bg-card p-6 orbital-shadow-subtle"
          >
            <tab.component />
          </TabsContent>
        ))}
      </Tabs>
    </div>
  )
}
