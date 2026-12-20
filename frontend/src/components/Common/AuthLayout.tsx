import orbitalArtwork from "@/assets/orbital-login-artwork.webp"
import { Appearance } from "@/components/Common/Appearance"
import { Logo } from "@/components/Common/Logo"
import { Footer } from "./Footer"

interface AuthLayoutProps {
  children: React.ReactNode
}

function OrbitalMotionOverlay() {
  return (
    <svg
      viewBox="0 0 800 800"
      fill="none"
      aria-hidden="true"
      className="orbital-motion-layer pointer-events-none absolute inset-0 h-full w-full"
      preserveAspectRatio="xMidYMid slice"
    >
      <defs>
        <radialGradient id="ao-login-pulse" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="#5EEAD4" stopOpacity="0.45" />
          <stop offset="45%" stopColor="#818CF8" stopOpacity="0.18" />
          <stop offset="100%" stopColor="#080D1A" stopOpacity="0" />
        </radialGradient>

        <linearGradient id="ao-streak-aurora" x1="0%" y1="0%" x2="100%" y2="0%">
          <stop offset="0%" stopColor="#5EEAD4" stopOpacity="0" />
          <stop offset="50%" stopColor="#5EEAD4" stopOpacity="0.95" />
          <stop offset="100%" stopColor="#818CF8" stopOpacity="0" />
        </linearGradient>

        <linearGradient id="ao-streak-iris" x1="0%" y1="0%" x2="100%" y2="0%">
          <stop offset="0%" stopColor="#818CF8" stopOpacity="0" />
          <stop offset="55%" stopColor="#C7D2FE" stopOpacity="0.9" />
          <stop offset="100%" stopColor="#5EEAD4" stopOpacity="0" />
        </linearGradient>

        <filter id="ao-soft-glow" x="-50%" y="-50%" width="200%" height="200%">
          <feGaussianBlur stdDeviation="4" result="blur" />
          <feMerge>
            <feMergeNode in="blur" />
            <feMergeNode in="SourceGraphic" />
          </feMerge>
        </filter>

        {/* Primary tilted orbital track */}
        <path
          id="ao-orbit-path-a"
          d="M 400,400 m -315,0 a 315,126 0 1,0 630,0 a 315,126 0 1,0 -630,0"
        />
        {/* Secondary counter-tilted orbital track */}
        <path
          id="ao-orbit-path-b"
          d="M 400,400 m -265,0 a 265,104 0 1,0 530,0 a 265,104 0 1,0 -530,0"
        />
      </defs>

      {/* Subtle breathing aura around the metallic sphere */}
      <circle
        cx="400"
        cy="392"
        r="118"
        fill="url(#ao-login-pulse)"
        className="orbital-core-pulse"
      />

      {/* Orbit A: Aurora energy pulse + orbiting satellite dot */}
      <g transform="rotate(-24 400 395)">
        <use
          href="#ao-orbit-path-a"
          stroke="url(#ao-streak-aurora)"
          strokeWidth="2"
          strokeLinecap="round"
          strokeDasharray="190 1010"
          className="orbital-dash-flow"
          filter="url(#ao-soft-glow)"
        />
        <circle r="4.2" fill="#5EEAD4" filter="url(#ao-soft-glow)">
          <animateMotion dur="11s" repeatCount="indefinite" rotate="auto">
            <mpath href="#ao-orbit-path-a" />
          </animateMotion>
        </circle>
        <circle r="2" fill="#FFFFFF">
          <animateMotion dur="11s" repeatCount="indefinite" rotate="auto">
            <mpath href="#ao-orbit-path-a" />
          </animateMotion>
        </circle>
      </g>

      {/* Orbit B: Iris light streak + counter-orbiting satellite */}
      <g transform="rotate(21 400 395)">
        <use
          href="#ao-orbit-path-b"
          stroke="url(#ao-streak-iris)"
          strokeWidth="1.6"
          strokeLinecap="round"
          strokeDasharray="150 950"
          className="orbital-dash-flow-reverse"
          filter="url(#ao-soft-glow)"
        />
        <circle r="3.6" fill="#A5B4FC" filter="url(#ao-soft-glow)">
          <animateMotion
            dur="15s"
            repeatCount="indefinite"
            keyPoints="1;0"
            keyTimes="0;1"
            calcMode="linear"
          >
            <mpath href="#ao-orbit-path-b" />
          </animateMotion>
        </circle>
      </g>
    </svg>
  )
}

export function AuthLayout({ children }: AuthLayoutProps) {
  return (
    <div className="grid min-h-svh bg-background text-foreground lg:grid-cols-[1.18fr_0.82fr] xl:grid-cols-[1.22fr_0.78fr]">
      {/* Cinematic left panel with standalone approved orbital artwork */}
      <aside className="silk-flow relative hidden overflow-hidden border-r border-[#1a243b] lg:flex lg:flex-col lg:justify-between">
        <img
          src={orbitalArtwork}
          alt=""
          aria-hidden="true"
          decoding="async"
          className="orbital-artwork-float pointer-events-none absolute inset-0 h-full w-full object-cover object-center select-none"
        />

        {/* Animated lightweight SVG orbiting light streaks & satellites */}
        <OrbitalMotionOverlay />

        {/* Subtle Silk Flow atmospheric edge scrims */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-gradient-to-b from-[#080D1A]/75 via-[#080D1A]/8 to-[#080D1A]/85"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-y-0 right-0 w-24 bg-gradient-to-l from-[#080D1A]/60 to-transparent"
        />

        {/* Top-left real HTML brand mark */}
        <div className="relative z-10 p-10 xl:p-12">
          <Logo variant="full" tone="light" size="lg" asLink={false} />
        </div>

        {/* Bottom-left brand promise — real HTML typography */}
        <div className="relative z-10 max-w-[38rem] p-10 xl:p-12">
          <p
            className="text-[1.625rem] font-medium leading-[1.3] tracking-[-0.02em] text-[#F1F5F9] xl:text-[1.875rem]"
            style={{ fontFamily: "var(--font-display)" }}
          >
            Every asset has a{" "}
            <span className="font-semibold text-[#A5B4FC]">story.</span> Every
            decision has{" "}
            <span className="font-semibold text-[#5EEAD4]">evidence.</span>
          </p>
        </div>
      </aside>

      {/* Right clean authentication column — matching 01-cinematic-login.png */}
      <div className="flex min-h-svh flex-col bg-background">
        <header className="flex h-20 shrink-0 items-center justify-between px-6 sm:px-10">
          <div className="lg:hidden">
            <Logo variant="full" size="md" asLink={false} />
          </div>
          <div className="ml-auto">
            <Appearance />
          </div>
        </header>

        <main className="flex flex-1 items-center justify-center px-6 pb-10 pt-2 sm:px-10">
          <div className="orbital-reveal w-full max-w-[376px]">{children}</div>
        </main>

        <Footer compact className="border-t-0 bg-transparent text-center" />
      </div>
    </div>
  )
}
