import { Appearance } from "@/components/Common/Appearance"
import { Logo } from "@/components/Common/Logo"
import { Footer } from "./Footer"

interface AuthLayoutProps {
  children: React.ReactNode
}

function OrbitalAtmosphere() {
  return (
    <svg
      viewBox="0 0 560 460"
      fill="none"
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 m-auto h-full w-full max-w-[560px] opacity-90"
    >
      <defs>
        <radialGradient id="orbital-core-glow" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="#818CF8" stopOpacity="0.28" />
          <stop offset="55%" stopColor="#5EEAD4" stopOpacity="0.08" />
          <stop offset="100%" stopColor="#090E1A" stopOpacity="0" />
        </radialGradient>
      </defs>

      <circle cx="280" cy="230" r="190" fill="url(#orbital-core-glow)" />

      {/* Outer precision ring */}
      <circle
        cx="280"
        cy="230"
        r="172"
        stroke="#26334D"
        strokeWidth="1"
        strokeDasharray="3 6"
      />
      {/* Mid orbit */}
      <ellipse
        cx="280"
        cy="230"
        rx="148"
        ry="74"
        transform="rotate(-22 280 230)"
        stroke="#818CF8"
        strokeOpacity="0.45"
        strokeWidth="1.25"
      />
      {/* Inner cross orbit */}
      <ellipse
        cx="280"
        cy="230"
        rx="108"
        ry="46"
        transform="rotate(28 280 230)"
        stroke="#5EEAD4"
        strokeOpacity="0.32"
        strokeWidth="1"
      />

      {/* Core node */}
      <circle
        cx="280"
        cy="230"
        r="18"
        fill="#141C2E"
        stroke="#818CF8"
        strokeWidth="1.5"
      />
      <circle cx="280" cy="230" r="5" fill="#5EEAD4" />

      {/* Orbiting pillar nodes */}
      <g className="orbit-spin-slow">
        <circle cx="417" cy="175" r="4.5" fill="#818CF8" />
        <circle
          cx="417"
          cy="175"
          r="9"
          stroke="#818CF8"
          strokeOpacity="0.35"
          strokeWidth="1"
        />
      </g>
      <circle cx="152" cy="278" r="4" fill="#5EEAD4" />
      <circle
        cx="152"
        cy="278"
        r="8.5"
        stroke="#5EEAD4"
        strokeOpacity="0.3"
        strokeWidth="1"
      />
      <circle cx="348" cy="300" r="3" fill="#F1F5F9" fillOpacity="0.85" />
    </svg>
  )
}

export function AuthLayout({ children }: AuthLayoutProps) {
  return (
    <div className="grid min-h-svh bg-background text-foreground lg:grid-cols-[1.08fr_0.92fr]">
      {/* Cinematic brand panel — desktop */}
      <aside className="silk-flow relative hidden overflow-hidden border-r border-[#1E293B] p-10 text-[#F1F5F9] lg:flex lg:flex-col lg:justify-between xl:p-14">
        <div className="relative z-10 flex items-center justify-between">
          <Logo variant="full" tone="light" asLink={false} />
        </div>

        <OrbitalAtmosphere />

        <div className="relative z-10 max-w-[46ch] space-y-5">
          <h2
            className="text-[2rem] font-bold leading-[1.15] tracking-[-0.025em] text-[#F1F5F9]"
            style={{ fontFamily: "var(--font-display)" }}
          >
            Every asset has a story. Every decision has evidence.
          </h2>
          <p className="text-[0.9375rem] leading-relaxed text-[#94A3B8]">
            The unified operational intelligence layer for physical asset
            lifecycles—connecting traceable identity, compliance readiness, and
            maintenance evidence in one platform.
          </p>

          <dl className="grid grid-cols-3 gap-4 border-t border-white/10 pt-5">
            <div>
              <dt className="text-xs font-medium text-[#94A3B8]">Identity</dt>
              <dd className="mt-1 text-xs font-semibold text-[#F1F5F9]">
                Digital Passport
              </dd>
            </div>
            <div>
              <dt className="text-xs font-medium text-[#94A3B8]">Clarity</dt>
              <dd className="mt-1 text-xs font-semibold text-[#F1F5F9]">
                Rule-Based Readiness
              </dd>
            </div>
            <div>
              <dt className="text-xs font-medium text-[#94A3B8]">Continuity</dt>
              <dd className="mt-1 text-xs font-semibold text-[#F1F5F9]">
                Unified Lifecycle
              </dd>
            </div>
          </dl>
        </div>
      </aside>

      {/* Authentication surface */}
      <div className="flex min-h-svh flex-col">
        <header className="flex h-16 shrink-0 items-center justify-between px-6 md:px-10">
          <div className="lg:hidden">
            <Logo variant="full" asLink={false} />
          </div>
          <div className="ml-auto">
            <Appearance />
          </div>
        </header>

        <main className="flex flex-1 items-center justify-center px-6 py-8 md:px-10">
          <div className="orbital-reveal w-full max-w-[390px] rounded-xl border border-border bg-card p-7 orbital-shadow-subtle sm:p-8">
            {children}
          </div>
        </main>

        <Footer compact />
      </div>
    </div>
  )
}
