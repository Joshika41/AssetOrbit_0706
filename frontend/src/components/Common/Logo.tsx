import { Link } from "@tanstack/react-router"

import { cn } from "@/lib/utils"

interface LogoProps {
  variant?: "full" | "icon" | "responsive"
  tone?: "auto" | "light"
  size?: "sm" | "md" | "lg"
  className?: string
  asLink?: boolean
}

function OrbitalMark({
  className,
  tone = "auto",
  size = "md",
}: {
  className?: string
  tone?: "auto" | "light"
  size?: "sm" | "md" | "lg"
}) {
  const gradId = tone === "light" ? "ao-ring-light" : "ao-ring-auto"
  const sizeClass =
    size === "lg" ? "size-9" : size === "sm" ? "size-6" : "size-7"

  return (
    <svg
      viewBox="0 0 36 28"
      fill="none"
      aria-hidden="true"
      className={cn(sizeClass, "shrink-0", className)}
    >
      <defs>
        <linearGradient
          id={gradId}
          x1="3"
          y1="23"
          x2="33"
          y2="5"
          gradientUnits="userSpaceOnUse"
        >
          <stop
            offset="0%"
            stopColor={tone === "light" ? "#5EEAD4" : "var(--accent-teal)"}
          />
          <stop
            offset="55%"
            stopColor={tone === "light" ? "#60A5FA" : "var(--info)"}
          />
          <stop
            offset="100%"
            stopColor={tone === "light" ? "#818CF8" : "var(--primary)"}
          />
        </linearGradient>
      </defs>
      {/* Outer sweeping tilted orbital ring — matches approved design references */}
      <ellipse
        cx="18"
        cy="14"
        rx="15"
        ry="6.6"
        transform="rotate(-26 18 14)"
        stroke={`url(#${gradId})`}
        strokeWidth="2.3"
      />
      {/* Delicate inner arc highlight */}
      <path
        d="M8.5 19.2C12.2 21.8 22.8 18.4 27.6 9.8"
        stroke={tone === "light" ? "#5EEAD4" : "var(--accent-teal)"}
        strokeOpacity="0.65"
        strokeWidth="1.2"
        strokeLinecap="round"
      />
      {/* Core precision node */}
      <circle
        cx="18"
        cy="14"
        r="3.2"
        className={tone === "light" ? "fill-[#F1F5F9]" : "fill-foreground"}
      />
      {/* Small satellite node */}
      <circle
        cx="29.4"
        cy="8.6"
        r="1.9"
        fill={tone === "light" ? "#818CF8" : "var(--primary)"}
      />
    </svg>
  )
}

export function Logo({
  variant = "full",
  tone = "auto",
  size = "md",
  className,
  asLink = true,
}: LogoProps) {
  const textSize =
    size === "lg"
      ? "text-[1.375rem]"
      : size === "sm"
        ? "text-[0.9375rem]"
        : "text-[1.125rem]"

  const wordmark = (
    <span
      className={cn(
        "font-bold tracking-[-0.025em] whitespace-nowrap leading-none",
        textSize,
        tone === "light" ? "text-[#F1F5F9]" : "text-foreground",
      )}
      style={{ fontFamily: "var(--font-display)" }}
    >
      AssetOrbit
    </span>
  )

  const content =
    variant === "responsive" ? (
      <span className={cn("inline-flex items-center gap-2.5", className)}>
        <OrbitalMark tone={tone} size={size} />
        <span className="group-data-[collapsible=icon]:hidden">{wordmark}</span>
      </span>
    ) : variant === "icon" ? (
      <OrbitalMark tone={tone} size={size} className={className} />
    ) : (
      <span className={cn("inline-flex items-center gap-2.5", className)}>
        <OrbitalMark tone={tone} size={size} />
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
