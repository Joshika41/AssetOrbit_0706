import { Pause, Play } from "lucide-react"
import { motion, useReducedMotion } from "motion/react"
import { useEffect, useState } from "react"
import orbitalArtwork from "@/assets/orbital-login-artwork.webp"

const EASE_OUT = [0.22, 1, 0.36, 1] as const

/**
 * Continuous cinematic orbital emblem for the authentication page.
 * Starts with an initial convergence formation, then glides seamlessly into
 * independent 16s / 22s / 28s CSS-driven orbital cycles until unmount.
 * Zero WebGL dependency; pauses when hidden or via the discreet toggle.
 */
export default function BrandFormation() {
  const reduced = Boolean(useReducedMotion())
  const [paused, setPaused] = useState(false)
  const [tabHidden, setTabHidden] = useState(false)

  useEffect(() => {
    const onVisibility = () => setTabHidden(document.hidden)
    onVisibility()
    document.addEventListener("visibilitychange", onVisibility)
    return () => document.removeEventListener("visibilitychange", onVisibility)
  }, [])

  const isRunning = !reduced && !paused && !tabHidden
  const playState = isRunning ? "running" : "paused"

  return (
    <div className="ao-brand-stage absolute inset-0 overflow-hidden bg-[#060D1A]">
      <style>{`
        @keyframes aoOrbitOuter {
          0%   { transform: rotate(-26deg) scale(1); }
          50%  { transform: rotate(154deg) scale(1.03); }
          100% { transform: rotate(334deg) scale(1); }
        }
        @keyframes aoOrbitInner {
          0%   { transform: rotate(34deg) scale(1); }
          50%  { transform: rotate(-146deg) scale(0.97); }
          100% { transform: rotate(-326deg) scale(1); }
        }
        @keyframes aoOrbitTrack {
          0%   { transform: rotate(0deg); }
          100% { transform: rotate(360deg); }
        }
        @keyframes aoCorePulse {
          0%, 100% { opacity: 0.78; transform: scale(0.96); }
          50%      { opacity: 1; transform: scale(1.06); }
        }
      `}</style>

      {/* Ambient studio backdrop */}
      <img
        alt=""
        src={orbitalArtwork}
        className="pointer-events-none absolute inset-0 h-full w-full scale-105 object-cover opacity-18 blur-[10px]"
        aria-hidden="true"
      />
      <div
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            "radial-gradient(ellipse 72% 62% at 50% 45%, rgba(30,78,108,0.46) 0%, rgba(22,38,72,0.44) 38%, rgba(6,13,26,0.94) 80%)",
        }}
        aria-hidden="true"
      />

      {/* Precision grid */}
      <div
        className="pointer-events-none absolute inset-0 opacity-25"
        style={{
          backgroundImage:
            "linear-gradient(rgba(148,163,184,0.14) 1px, transparent 1px), linear-gradient(90deg, rgba(148,163,184,0.14) 1px, transparent 1px)",
          backgroundSize: "44px 44px",
          maskImage:
            "radial-gradient(ellipse at 50% 46%, black 22%, transparent 74%)",
        }}
        aria-hidden="true"
      />

      {/* Prominent layered orbital emblem */}
      <motion.div
        className="pointer-events-none absolute inset-0 flex items-center justify-center pb-14"
        initial={
          reduced ? { opacity: 1, scale: 1 } : { opacity: 0.35, scale: 0.88 }
        }
        animate={{ opacity: 1, scale: 1 }}
        transition={{ duration: 1.2, ease: EASE_OUT }}
      >
        <div className="relative h-[380px] w-[380px] sm:h-[480px] sm:w-[480px]">
          <svg
            viewBox="0 0 480 480"
            className="h-full w-full overflow-visible drop-shadow-[0_24px_48px_rgba(2,8,20,0.82)]"
            role="img"
            aria-label="AssetOrbit orbital emblem"
          >
            <defs>
              <linearGradient
                id="aoOuterMetal"
                x1="0%"
                y1="0%"
                x2="100%"
                y2="100%"
              >
                <stop offset="0%" stopColor="#172638" />
                <stop offset="17%" stopColor="#788C99" />
                <stop offset="31%" stopColor="#E6EEF2" />
                <stop offset="43%" stopColor="#8C9FA9" />
                <stop offset="53%" stopColor="#29494F" />
                <stop offset="59%" stopColor="#258C86" />
                <stop offset="73%" stopColor="#B9C7D1" />
                <stop offset="84%" stopColor="#E6EEF2" />
                <stop offset="100%" stopColor="#536A78" />
              </linearGradient>
              <linearGradient
                id="aoInnerMetal"
                x1="100%"
                y1="0%"
                x2="0%"
                y2="100%"
              >
                <stop offset="0%" stopColor="#E6EEF2" />
                <stop offset="20%" stopColor="#59BDB5" />
                <stop offset="38%" stopColor="#124B50" />
                <stop offset="54%" stopColor="#B9C7D1" />
                <stop offset="68%" stopColor="#258C86" />
                <stop offset="84%" stopColor="#E6EEF2" />
                <stop offset="100%" stopColor="#172638" />
              </linearGradient>
              <radialGradient id="aoSphere" cx="38%" cy="32%" r="66%">
                <stop offset="0%" stopColor="#F5FAFC" />
                <stop offset="22%" stopColor="#59BDB5" />
                <stop offset="50%" stopColor="#258C86" />
                <stop offset="74%" stopColor="#124B50" />
                <stop offset="100%" stopColor="#0B1424" />
              </radialGradient>
              <radialGradient id="aoSphereHalo" cx="50%" cy="50%" r="50%">
                <stop offset="0%" stopColor="rgba(89,189,181,0.44)" />
                <stop offset="45%" stopColor="rgba(37,140,134,0.22)" />
                <stop offset="78%" stopColor="rgba(18,75,80,0.08)" />
                <stop offset="100%" stopColor="rgba(11,20,36,0)" />
              </radialGradient>
            </defs>

            {/* Ambient breathing core halo */}
            <g
              style={{
                transformOrigin: "240px 240px",
                animation: reduced
                  ? "none"
                  : "aoCorePulse 7s ease-in-out infinite",
                animationPlayState: playState,
              }}
            >
              <circle cx="240" cy="240" r="142" fill="url(#aoSphereHalo)" />
            </g>

            {/* Layer 1: Outer fine dashed telemetry track (28s cycle) */}
            <g
              data-orbit-layer="track"
              style={{
                transformOrigin: "240px 240px",
                animation: reduced
                  ? "none"
                  : "aoOrbitTrack 28s linear infinite",
                animationPlayState: playState,
              }}
            >
              <circle
                cx="240"
                cy="240"
                r="196"
                fill="none"
                stroke="#94A3B8"
                strokeWidth="1"
                strokeDasharray="3 8"
                opacity="0.48"
              />
              <circle
                cx="240"
                cy="240"
                r="176"
                fill="none"
                stroke="#64748B"
                strokeWidth="0.75"
                opacity="0.28"
              />
              <circle cx="240" cy="44" r="4.5" fill="#5EEAD4" />
              <circle cx="410" cy="338" r="4" fill="#818CF8" />
              <circle cx="70" cy="338" r="3.5" fill="#E2E8F0" />
            </g>

            {/* Layer 2: Wide interlocking outer metallic ring (22s cycle) */}
            <g
              data-orbit-layer="outer"
              style={{
                transformOrigin: "240px 240px",
                animation: reduced
                  ? "none"
                  : "aoOrbitOuter 22s linear infinite",
                animationPlayState: playState,
              }}
            >
              <ellipse
                cx="240"
                cy="240"
                rx="172"
                ry="68"
                fill="none"
                stroke="url(#aoOuterMetal)"
                strokeWidth="19"
                opacity="0.96"
              />
              <ellipse
                cx="240"
                cy="240"
                rx="172"
                ry="68"
                fill="none"
                stroke="#FFFFFF"
                strokeWidth="1.2"
                opacity="0.48"
              />
              <circle cx="412" cy="240" r="5" fill="#F8FAFC" opacity="0.9" />
            </g>

            {/* Layer 3: Interlocking inner chrome/teal ring (16s counter-cycle) */}
            <g
              data-orbit-layer="inner"
              style={{
                transformOrigin: "240px 240px",
                animation: reduced
                  ? "none"
                  : "aoOrbitInner 16s linear infinite",
                animationPlayState: playState,
              }}
            >
              <ellipse
                cx="240"
                cy="240"
                rx="144"
                ry="56"
                fill="none"
                stroke="url(#aoInnerMetal)"
                strokeWidth="14"
                opacity="0.95"
              />
              <ellipse
                cx="240"
                cy="240"
                rx="144"
                ry="56"
                fill="none"
                stroke="#99F6E4"
                strokeWidth="1"
                opacity="0.55"
              />
              <circle cx="96" cy="240" r="4.5" fill="#2DD4BF" />
            </g>

            {/* Layer 4: Luminous central sphere */}
            <g>
              <circle
                cx="240"
                cy="240"
                r="52"
                fill="url(#aoSphere)"
                stroke="rgba(255,255,255,0.42)"
                strokeWidth="1.5"
              />
              <ellipse
                cx="222"
                cy="221"
                rx="16"
                ry="9.5"
                fill="rgba(255,255,255,0.62)"
                transform="rotate(-28 222 221)"
              />
            </g>
          </svg>
        </div>
      </motion.div>

      {/* Discreet accessible pause/resume toggle (no loud Replay/Skip buttons) */}
      {!reduced ? (
        <button
          type="button"
          onClick={() => setPaused((p) => !p)}
          aria-pressed={paused}
          aria-label={
            paused ? "Resume background motion" : "Pause background motion"
          }
          title={paused ? "Resume ambient motion" : "Pause ambient motion"}
          className="absolute bottom-5 right-5 z-20 flex size-8 items-center justify-center rounded-full border border-white/15 bg-[#0B1425]/65 text-slate-300 transition-colors hover:border-white/30 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
        >
          {paused ? (
            <Play className="size-3.5" aria-hidden="true" />
          ) : (
            <Pause className="size-3.5" aria-hidden="true" />
          )}
        </button>
      ) : null}
    </div>
  )
}
