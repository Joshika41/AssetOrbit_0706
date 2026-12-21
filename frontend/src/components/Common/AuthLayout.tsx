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
