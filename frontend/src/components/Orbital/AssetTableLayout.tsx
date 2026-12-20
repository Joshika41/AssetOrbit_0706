import { Calendar, ChevronRight, PackageOpen } from "lucide-react"

import { EmptyState } from "@/components/Common/StateFeedback"
import {
  type SemanticStatus,
  StatusBadge,
} from "@/components/Common/StatusBadge"
import { cn } from "@/lib/utils"

export interface AssetTableRow {
  id: string
  assetTag: string
  name: string
  subtitle?: string
  location?: string
  thumbnailUrl?: string
  readinessStatus: SemanticStatus
  readinessLabel: string
  readinessScore?: number
  nextMaintenanceLabel?: string
  nextMaintenanceDetail?: string
  onSelect?: () => void
}

export interface AssetTableLayoutProps {
  title?: string
  description?: string
  assets: AssetTableRow[]
  headerAction?: React.ReactNode
  emptyTitle?: string
  emptyDescription?: string
  className?: string
}

/**
 * Reusable typed asset table layout matching 02-dashboard-dark / 03-dashboard-light.
 * Accepts real data via props and renders an honest empty state when empty.
 */
export function AssetTableLayout({
  title = "Asset fleet",
  description = "Key assets, readiness, and upcoming maintenance.",
  assets,
  headerAction,
  emptyTitle = "No assets registered yet",
  emptyDescription = "Register an asset to generate its Digital Asset Passport and track readiness.",
  className,
}: AssetTableLayoutProps) {
  return (
    <section
      aria-label={title}
      className={cn(
        "overflow-hidden rounded-xl border border-border bg-card orbital-shadow-subtle",
        className,
      )}
    >
      <div className="flex flex-wrap items-end justify-between gap-3 border-b border-border px-5 py-4">
        <div>
          <h2
            className="text-base font-semibold tracking-[-0.01em] text-foreground"
            style={{ fontFamily: "var(--font-display)" }}
          >
            {title}
          </h2>
          {description ? (
            <p className="mt-0.5 text-xs text-muted-foreground">
              {description}
            </p>
          ) : null}
        </div>
        {headerAction}
      </div>

      {assets.length === 0 ? (
        <div className="p-5">
          <EmptyState
            icon={<PackageOpen className="size-5" aria-hidden="true" />}
            title={emptyTitle}
            description={emptyDescription}
          />
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[680px] border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-border bg-muted/40 text-xs font-semibold text-muted-foreground">
                <th scope="col" className="px-5 py-3">
                  Asset
                </th>
                <th scope="col" className="px-4 py-3">
                  Asset ID
                </th>
                <th scope="col" className="px-4 py-3">
                  Site / Location
                </th>
                <th scope="col" className="px-4 py-3">
                  Lifecycle Status
                </th>
                <th scope="col" className="px-4 py-3">
                  Maintenance due
                </th>
                <th scope="col" className="px-4 py-3 text-right">
                  <span className="sr-only">Open</span>
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {assets.map((asset) => (
                <tr
                  key={asset.id}
                  className={cn(
                    "transition-colors hover:bg-accent/40",
                    asset.onSelect && "cursor-pointer",
                  )}
                  onClick={asset.onSelect}
                >
                  <td className="px-5 py-3.5">
                    <div className="flex items-center gap-3">
                      {asset.thumbnailUrl ? (
                        <img
                          src={asset.thumbnailUrl}
                          alt={asset.name}
                          className="h-10 w-14 shrink-0 rounded-md border border-border object-cover"
                        />
                      ) : (
                        <div className="flex h-10 w-14 shrink-0 items-center justify-center rounded-md border border-border bg-muted text-muted-foreground">
                          <PackageOpen className="size-4" aria-hidden="true" />
                        </div>
                      )}
                      <div className="min-w-0">
                        <p className="truncate font-semibold text-foreground">
                          {asset.name}
                        </p>
                        {asset.subtitle ? (
                          <p className="truncate text-xs text-muted-foreground">
                            {asset.subtitle}
                          </p>
                        ) : null}
                      </div>
                    </div>
                  </td>
                  <td className="px-4 py-3.5">
                    <span className="orbital-mono inline-flex rounded-md border border-border bg-muted/60 px-2 py-0.5 text-xs font-medium text-foreground">
                      {asset.assetTag}
                    </span>
                  </td>
                  <td className="px-4 py-3.5 text-xs text-muted-foreground">
                    {asset.location ?? "—"}
                  </td>
                  <td className="px-4 py-3.5">
                    <div className="inline-flex items-center gap-2">
                      <StatusBadge
                        status={asset.readinessStatus}
                        label={asset.readinessLabel}
                      />
                      {typeof asset.readinessScore === "number" ? (
                        <span className="orbital-mono text-xs font-medium text-muted-foreground">
                          {Math.round(asset.readinessScore)}%
                        </span>
                      ) : null}
                    </div>
                  </td>
                  <td className="px-4 py-3.5">
                    {asset.nextMaintenanceLabel ? (
                      <div className="flex items-start gap-2 text-xs">
                        <Calendar
                          className="mt-0.5 size-3.5 shrink-0 text-muted-foreground"
                          aria-hidden="true"
                        />
                        <div>
                          <p className="font-medium text-foreground">
                            {asset.nextMaintenanceLabel}
                          </p>
                          {asset.nextMaintenanceDetail ? (
                            <p className="text-muted-foreground">
                              {asset.nextMaintenanceDetail}
                            </p>
                          ) : null}
                        </div>
                      </div>
                    ) : (
                      <span className="text-xs text-muted-foreground">—</span>
                    )}
                  </td>
                  <td className="px-4 py-3.5 text-right">
                    {asset.onSelect ? (
                      <ChevronRight
                        className="ml-auto size-4 text-muted-foreground"
                        aria-hidden="true"
                      />
                    ) : null}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  )
}
