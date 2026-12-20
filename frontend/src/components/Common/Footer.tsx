import { cn } from "@/lib/utils"

interface FooterProps {
  compact?: boolean
  className?: string
}

export function Footer({ compact = false, className }: FooterProps) {
  const currentYear = new Date().getFullYear()

  return (
    <footer
      className={cn(
        "border-t border-border px-6 text-xs text-muted-foreground",
        compact ? "py-4" : "py-4 md:px-8",
        className,
      )}
    >
      <div className="mx-auto flex max-w-[1440px] flex-col items-center justify-between gap-2 sm:flex-row">
        <p>AssetOrbit · Operational Intelligence © {currentYear}</p>
        <p className="orbital-mono text-[11px] text-muted-foreground/80">
          Orbital Intelligence
        </p>
      </div>
    </footer>
  )
}
