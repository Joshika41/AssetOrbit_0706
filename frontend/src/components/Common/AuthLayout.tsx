import { motion, useReducedMotion } from "motion/react"
import { lazy, Suspense, useEffect, useState } from "react"
import orbitalArtwork from "@/assets/orbital-login-artwork.webp"

const BrandFormation = lazy(
  () => import("@/components/Immersive/BrandFormation"),
)

import { Appearance } from "@/components/Common/Appearance"
import { Logo } from "@/components/Common/Logo"
import { Footer } from "./Footer"

interface AuthLayoutProps {
  children: React.ReactNode
}

export function AuthLayout({ children }: AuthLayoutProps) {
  const reduced = Boolean(useReducedMotion())
  const [desktop, setDesktop] = useState(
    () => window.matchMedia("(min-width: 1024px)").matches,
  )
  useEffect(() => {
    const query = window.matchMedia("(min-width: 1024px)")
    const update = () => setDesktop(query.matches)
    query.addEventListener("change", update)
    return () => query.removeEventListener("change", update)
  }, [])
  return (
    <div className="grid min-h-svh bg-background text-foreground lg:grid-cols-[1.18fr_0.82fr] xl:grid-cols-[1.22fr_0.78fr]">
      {/* Cinematic left panel with standalone approved orbital artwork */}
      <aside className="silk-flow relative hidden overflow-hidden border-r border-[#1a243b] lg:flex lg:flex-col lg:justify-between">
        <Suspense
          fallback={
            <img
              src={orbitalArtwork}
              alt=""
              className="absolute inset-0 h-full w-full object-cover"
            />
          }
        >
          {desktop && <BrandFormation />}
        </Suspense>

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

        {/* Bottom-left brand promise — Space Grotesk display typography */}
        <div className="relative z-10 max-w-[40rem] p-10 xl:p-12">
          <p
            className="text-[1.875rem] font-semibold leading-[1.2] tracking-[-0.025em] text-[#F1F5F9] xl:text-[2.125rem]"
            style={{ fontFamily: "var(--font-display)" }}
          >
            Every asset has a <span className="text-[#A5B4FC]">story.</span>{" "}
            Every decision has <span className="text-[#59BDB5]">evidence.</span>
          </p>
        </div>
      </aside>

      {/* Right credential workspace — Luminous Titanium Teal surface */}
      <div className="ao-auth-teal flex min-h-svh flex-col">
        {/* Primary animated molten liquid-titanium pour at upper-left seam */}
        <svg
          viewBox="0 0 280 340"
          className="pointer-events-none absolute left-0 top-0 z-[1] hidden h-[320px] w-[260px] select-none lg:block"
          aria-hidden="true"
        >
          <defs>
            <linearGradient
              id="ltMoltenBody"
              x1="0%"
              y1="0%"
              x2="100%"
              y2="100%"
            >
              <stop offset="0%" stopColor="#F8FCFD" />
              <stop offset="14%" stopColor="#B9C7D1" />
              <stop offset="28%" stopColor="#0B1424" />
              <stop offset="44%" stopColor="#124B50" />
              <stop offset="56%" stopColor="#32D5C1" />
              <stop offset="68%" stopColor="#E6EEF2" />
              <stop offset="84%" stopColor="#1E2F42" />
              <stop offset="100%" stopColor="#94A8B5" />
            </linearGradient>
            <linearGradient
              id="ltMoltenCore"
              x1="12%"
              y1="0%"
              x2="88%"
              y2="100%"
            >
              <stop offset="0%" stopColor="#FFFFFF" />
              <stop offset="24%" stopColor="#59BDB5" />
              <stop offset="46%" stopColor="#0B1424" />
              <stop offset="70%" stopColor="#CBD5E1" />
              <stop offset="100%" stopColor="#FFFFFF" />
            </linearGradient>
            <radialGradient id="ltBead" cx="34%" cy="30%" r="68%">
              <stop offset="0%" stopColor="#FFFFFF" />
              <stop offset="26%" stopColor="#E6EEF2" />
              <stop offset="54%" stopColor="#20C7B5" />
              <stop offset="82%" stopColor="#0B1424" />
              <stop offset="100%" stopColor="#536A78" />
            </radialGradient>
            <filter
              id="ltMoltenShadow"
              x="-18%"
              y="-12%"
              width="145%"
              height="140%"
            >
              <feDropShadow
                dx="6"
                dy="14"
                stdDeviation="10"
                floodColor="#07101C"
                floodOpacity="0.42"
              />
            </filter>
          </defs>

          {/* Main thick oozing ribbon */}
          <motion.g
            filter="url(#ltMoltenShadow)"
            style={{ transformOrigin: "0px 0px" }}
            animate={
              reduced
                ? undefined
                : {
                    y: [0, 8, -2, 0],
                    scaleY: [1, 1.055, 0.985, 1],
                    scaleX: [1, 1.03, 0.975, 1],
                  }
            }
            transition={{
              duration: 11,
              repeat: Number.POSITIVE_INFINITY,
              ease: "easeInOut",
            }}
          >
            {/* Outer thick sculpted chrome body */}
            <path
              d="M0,-8 C56,-8 146,-6 184,0 C158,28 118,34 86,58 C54,82 88,118 82,162 C76,204 38,224 22,262 C12,284 6,300 0,318 L0,256 C8,234 24,218 28,192 C32,166 10,138 14,104 C18,74 44,54 0,24 Z"
              fill="url(#ltMoltenBody)"
            />
            {/* Secondary thick diagonal inner fold */}
            <motion.path
              d="M0,14 C64,12 128,10 156,12 C124,34 82,48 64,76 C46,104 72,130 62,166 C52,202 22,226 0,264 L0,224 C16,200 32,180 34,154 C36,128 14,104 20,76 C26,48 56,30 0,20 Z"
              fill="url(#ltMoltenCore)"
              opacity="0.92"
              animate={
                reduced
                  ? undefined
                  : {
                      opacity: [0.86, 1, 0.82, 0.86],
                      x: [0, 3, -1.5, 0],
                    }
              }
              transition={{
                duration: 8.5,
                repeat: Number.POSITIVE_INFINITY,
                ease: "easeInOut",
              }}
            />
            {/* Razor-sharp moving specular platinum highlight */}
            <motion.path
              d="M166,2 C136,24 98,38 74,62 C48,88 76,118 70,158 C64,196 34,220 12,268"
              fill="none"
              stroke="#FFFFFF"
              strokeWidth="2.8"
              strokeLinecap="round"
              strokeOpacity="0.9"
              animate={
                reduced
                  ? undefined
                  : {
                      strokeOpacity: [0.7, 1, 0.65, 0.7],
                      strokeDasharray: ["160 40", "210 30", "160 40"],
                    }
              }
              transition={{
                duration: 7,
                repeat: Number.POSITIVE_INFINITY,
                ease: "easeInOut",
              }}
            />
            {/* Inner holographic teal bounce reflection */}
            <path
              d="M94,28 C58,48 42,74 52,108 C62,140 46,178 18,216"
              fill="none"
              stroke="#59BDB5"
              strokeWidth="3.2"
              strokeLinecap="round"
              strokeOpacity="0.62"
            />
          </motion.g>

          {/* Oozing satellite liquid-mercury droplet #1 */}
          <motion.g
            filter="url(#ltMoltenShadow)"
            animate={
              reduced
                ? undefined
                : {
                    y: [0, 14, 4, 0],
                    x: [0, -3, 2, 0],
                    scale: [1, 1.12, 0.94, 1],
                  }
            }
            transition={{
              duration: 9.5,
              repeat: Number.POSITIVE_INFINITY,
              ease: "easeInOut",
            }}
            style={{ transformOrigin: "102px 136px" }}
          >
            <ellipse
              cx="102"
              cy="136"
              rx="10"
              ry="13"
              fill="url(#ltBead)"
              transform="rotate(-14 102 136)"
            />
            <ellipse
              cx="99"
              cy="131"
              rx="3.2"
              ry="2"
              fill="#FFFFFF"
              opacity="0.9"
              transform="rotate(-24 99 131)"
            />
          </motion.g>

          {/* Oozing satellite liquid-mercury droplet #2 */}
          <motion.g
            filter="url(#ltMoltenShadow)"
            animate={
              reduced
                ? undefined
                : {
                    y: [0, 10, -2, 0],
                    scale: [1, 0.9, 1.1, 1],
                  }
            }
            transition={{
              duration: 12.5,
              repeat: Number.POSITIVE_INFINITY,
              ease: "easeInOut",
            }}
            style={{ transformOrigin: "62px 238px" }}
          >
            <ellipse cx="62" cy="238" rx="6.5" ry="8" fill="url(#ltBead)" />
            <circle cx="60" cy="235" r="1.8" fill="#FFFFFF" opacity="0.9" />
          </motion.g>
        </svg>

        {/* Secondary animated thick liquid-silver curl at lower-right corner (clear of footer) */}
        <svg
          viewBox="0 0 280 140"
          className="pointer-events-none absolute bottom-11 right-0 z-[1] hidden h-[116px] w-[240px] select-none sm:block"
          aria-hidden="true"
        >
          <defs>
            <linearGradient
              id="ltCornerThick"
              x1="0%"
              y1="100%"
              x2="100%"
              y2="0%"
            >
              <stop offset="0%" stopColor="#13A99F" stopOpacity="0" />
              <stop offset="18%" stopColor="#0B1424" />
              <stop offset="38%" stopColor="#20C7B5" />
              <stop offset="56%" stopColor="#E6EEF2" />
              <stop offset="74%" stopColor="#334155" />
              <stop offset="90%" stopColor="#B9C7D1" />
              <stop offset="100%" stopColor="#FFFFFF" />
            </linearGradient>
            <filter
              id="ltCornerShadow"
              x="-15%"
              y="-20%"
              width="130%"
              height="150%"
            >
              <feDropShadow
                dx="-4"
                dy="8"
                stdDeviation="7"
                floodColor="#07101C"
                floodOpacity="0.38"
              />
            </filter>
          </defs>
          <motion.g
            filter="url(#ltCornerShadow)"
            style={{ transformOrigin: "280px 100px" }}
            animate={
              reduced
                ? undefined
                : {
                    x: [0, -8, 2, 0],
                    y: [0, -5, 2, 0],
                    scaleY: [1, 1.07, 0.97, 1],
                  }
            }
            transition={{
              duration: 10.5,
              repeat: Number.POSITIVE_INFINITY,
              ease: "easeInOut",
            }}
          >
            <path
              d="M36,140 C86,104 134,88 182,58 C216,38 250,20 280,14 L280,68 C242,74 204,88 168,108 C142,122 122,134 108,140 Z"
              fill="url(#ltCornerThick)"
            />
            <motion.path
              d="M66,140 C112,108 156,92 198,64 C228,44 256,30 280,24"
              fill="none"
              stroke="#FFFFFF"
              strokeWidth="2.4"
              strokeLinecap="round"
              strokeOpacity="0.92"
              animate={reduced ? undefined : { strokeOpacity: [0.68, 1, 0.68] }}
              transition={{
                duration: 7.5,
                repeat: Number.POSITIVE_INFINITY,
                ease: "easeInOut",
              }}
            />
            <path
              d="M114,132 C152,110 198,92 276,56"
              fill="none"
              stroke="#59BDB5"
              strokeWidth="2.5"
              strokeLinecap="round"
              strokeOpacity="0.58"
            />
          </motion.g>
          {/* Floating droplet near lower-right curl */}
          <motion.g
            filter="url(#ltCornerShadow)"
            animate={
              reduced
                ? undefined
                : {
                    x: [0, -7, 2, 0],
                    y: [0, -6, 2, 0],
                    scale: [1, 1.14, 0.92, 1],
                  }
            }
            transition={{
              duration: 9,
              repeat: Number.POSITIVE_INFINITY,
              ease: "easeInOut",
            }}
            style={{ transformOrigin: "194px 36px" }}
          >
            <ellipse
              cx="194"
              cy="36"
              rx="7.5"
              ry="6"
              fill="url(#ltBead)"
              transform="rotate(-28 194 36)"
            />
            <circle cx="191" cy="34" r="1.8" fill="#FFFFFF" opacity="0.92" />
          </motion.g>
        </svg>

        <header className="relative z-10 flex h-20 shrink-0 items-center justify-between px-6 sm:px-10">
          <div className="lg:hidden">
            <Logo variant="full" size="md" asLink={false} />
          </div>
          <div className="ml-auto">
            <Appearance />
          </div>
        </header>

        <main className="relative z-10 flex flex-1 items-center justify-center px-6 pb-10 pt-2 sm:px-10">
          <div className="orbital-reveal w-full max-w-[376px]">{children}</div>
        </main>

        <Footer
          compact
          className="relative z-10 border-t-0 bg-transparent text-center"
        />
      </div>
    </div>
  )
}
