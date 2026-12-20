import { Link } from "@tanstack/react-router"

import { cn } from "@/lib/utils"

interface LogoProps {
  variant?: "full" | "icon" | "responsive"
  tone?: "auto" | "light"
  className?: string
  asLink?: boolean
}

function OrbitalMark({
  className,
  tone = "auto",
}: {
  className?: string
  tone?: "auto" | "light"
}) {
  return (
    <svg
      viewBox="0 0 32 32"
      fill="none"
      aria-hidden="true"
      className={cn("size-7 shrink-0", className)}
    >
      <rect
        width="32"
        height="32"
        rx="8"
        className={
          tone === "light"
            ? "fill-white/10 stroke-white/20"
            : "fill-[#141C2E] stroke-[#26334D] dark:fill-[#1C2740] dark:stroke-[#334466]"
        }
        strokeWidth="1"
      />
      <ellipse
        cx="16"
        cy="16"
        rx="10.25"
        ry="4.75"
        transform="rotate(-28 16 16)"
        className={tone === "light" ? "stroke-[#818CF8]" : "stroke-[#818CF8]"}
        strokeWidth="1.8"
      />
      <circle
        cx="16"
        cy="16"
        r="3.2"
        className={tone === "light" ? "fill-[#5EEAD4]" : "fill-[#5EEAD4]"}
      />
      <circle
        cx="24.2"
        cy="11.6"
        r="1.65"
        className={tone === "light" ? "fill-[#F1F5F9]" : "fill-[#F1F5F9]"}
      />
    </svg>
  )
}

export function Logo({
  variant = "full",
  tone = "auto",
  className,
  asLink = true,
}: LogoProps) {
  const wordmark = (
    <span
      className={cn(
        "font-[var(--font-display)] text-[1.0625rem] font-bold tracking-[-0.02em] whitespace-nowrap",
        tone === "light" ? "text-[#F1F5F9]" : "text-foreground",
      )}
      style={{ fontFamily: "var(--font-display)" }}
    >
      Asset
      <span className={tone === "light" ? "text-[#818CF8]" : "text-primary"}>
        Orbit
      </span>
    </span>
  )

  const content =
    variant === "responsive" ? (
      <span className={cn("inline-flex items-center gap-2.5", className)}>
        <OrbitalMark tone={tone} />
        <span className="group-data-[collapsible=icon]:hidden">{wordmark}</span>
      </span>
    ) : variant === "icon" ? (
      <OrbitalMark tone={tone} className={className} />
    ) : (
      <span className={cn("inline-flex items-center gap-2.5", className)}>
        <OrbitalMark tone={tone} />
        {wordmark}
      </span>
    )

  if (!asLink) {
    return content
  }

  return (
    <Link
      to="/"
      aria-label="AssetOrbit Home"
      className="inline-flex items-center rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background"
    >
      {content}
    </Link>
  )
}
