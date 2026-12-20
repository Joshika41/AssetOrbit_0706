import { MapPin, Package, User } from "lucide-react"

import {
  type SemanticStatus,
  StatusBadge,
} from "@/components/Common/StatusBadge"
import { cn } from "@/lib/utils"

export interface AssetIdentityHeaderProps {
  name: string
  assetTag: string
  site?: string
  custodian?: string
  imageUrl?: string
  status: SemanticStatus
  statusLabel: string
  statusDetail?: string
  action?: React.ReactNode
  qrSlot?: React.ReactNode
  className?: string
}

/**
 * Digital Asset Passport identity banner matching 04-digital-asset-passport.png.
 * Pure presentation component driven by real asset records.
 */
export function AssetIdentityHeader({
  name,
  assetTag,
  site,
  custodian,
  imageUrl,
  status,
  statusLabel,
  statusDetail,
  action,
  qrSlot,
  className,
}: AssetIdentityHeaderProps) {
  return (
    <section
      aria-label="Digital Asset Passport summary"
      className={cn(
        "orbital-reveal grid gap-5 rounded-xl border border-border bg-card p-5 orbital-shadow-subtle lg:grid-cols-[260px_1fr_auto] lg:items-center",
        className,
      )}
    >
      {/* Visual thumbnail */}
      <div className="aspect-[16/10] w-full overflow-hidden rounded-lg border border-border bg-muted lg:aspect-auto lg:h-[152px]">
        {imageUrl ? (
          <img
            src={imageUrl}
            alt={name}
            className="h-full w-full object-cover"
          />
        ) : (
          <div className="flex h-full w-full items-center justify-center text-muted-foreground">
            <Package className="size-8" aria-hidden="true" />
          </div>
        )}
      </div>

      {/* Identity metadata */}
      <div className="min-w-0 space-y-3">
        <div className="space-y-1.5">
          <h2
            className="truncate text-2xl font-bold tracking-[-0.02em] text-foreground"
            style={{ fontFamily: "var(--font-display)" }}
          >
            {name}
          </h2>
          <span className="orbital-mono inline-flex items-center gap-1.5 rounded-md border border-border bg-muted/60 px-2.5 py-0.5 text-xs font-semibold text-foreground">
            <span className="text-muted-foreground">ID</span>
            {assetTag}
          </span>
        </div>

        <dl className="grid gap-1.5 text-sm sm:grid-cols-2">
          {site ? (
            <div className="flex items-center gap-2 text-muted-foreground">
              <MapPin className="size-3.5 shrink-0" aria-hidden="true" />
              <dt className="sr-only">Site</dt>
              <dd className="truncate font-medium text-foreground">{site}</dd>
            </div>
          ) : null}
          {custodian ? (
            <div className="flex items-center gap-2 text-muted-foreground">
              <User className="size-3.5 shrink-0" aria-hidden="true" />
              <dt className="sr-only">Custodian</dt>
              <dd className="truncate font-medium text-foreground">
                {custodian}
              </dd>
            </div>
          ) : null}
        </dl>
      </div>

      {/* Status + optional QR & CTA */}
      <div className="flex flex-col items-start gap-3 border-t border-border pt-4 lg:min-w-[210px] lg:border-l lg:border-t-0 lg:pl-5 lg:pt-0">
        {qrSlot}
        <div className="space-y-1">
          <StatusBadge status={status} label={statusLabel} />
          {statusDetail ? (
            <p className="text-xs text-muted-foreground">{statusDetail}</p>
          ) : null}
        </div>
        {action ? <div className="w-full pt-0.5">{action}</div> : null}
      </div>
    </section>
  )
}
