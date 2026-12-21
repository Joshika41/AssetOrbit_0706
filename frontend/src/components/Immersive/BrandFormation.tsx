import { RotateCcw, SkipForward } from "lucide-react"
import { useReducedMotion } from "motion/react"
import { useCallback, useEffect, useMemo, useRef, useState } from "react"
import orbitalArtwork from "@/assets/orbital-login-artwork.webp"
import { brandScene } from "./geometry"
import { SceneCanvas, type View } from "./SceneCanvas"

/** Nonblocking cinematic sequence; no auth or API dependency. */
export default function BrandFormation() {
  const scene = useMemo(brandScene, [])
  const reduced = Boolean(useReducedMotion())
  const assembled: View = {
    yaw: scene.yaw,
    pitch: scene.pitch,
    zoom: 1,
    explosion: 0,
  }
  const [view, setView] = useState<View>({
    ...assembled,
    yaw: -0.38,
    explosion: 1,
  })
  const timer = useRef<number | undefined>(undefined)
  const [unavailable, setUnavailable] = useState(false)
  const replay = useCallback(() => {
    window.clearTimeout(timer.current)
    if (reduced) {
      setView({ yaw: scene.yaw, pitch: scene.pitch, zoom: 1, explosion: 0 })
      return
    }
    setView({ yaw: -0.38, pitch: scene.pitch, zoom: 0.86, explosion: 1 })
    timer.current = window.setTimeout(
      () =>
        setView({ yaw: scene.yaw, pitch: scene.pitch, zoom: 1, explosion: 0 }),
      400,
    )
  }, [reduced, scene])
  useEffect(() => {
    replay()
    return () => window.clearTimeout(timer.current)
  }, [replay])
  return (
    <div className="ao-brand-stage absolute inset-0">
      <div className="ao-brand-halo" aria-hidden="true" />
      <img
        alt=""
        src={orbitalArtwork}
        className={
          unavailable
            ? "absolute inset-0 h-full w-full object-cover"
            : "ao-brand-backdrop absolute inset-0 h-full w-full object-cover"
        }
      />
      {!unavailable && (
        <SceneCanvas
          scene={scene}
          view={view}
          reduced={reduced}
          onUnavailable={() => setUnavailable(true)}
          className="ao-brand-canvas absolute inset-0 h-full w-full"
        />
      )}
      {!reduced && !unavailable && (
        <div className="absolute bottom-28 right-7 z-20 flex gap-2">
          <button
            type="button"
            className="ao-brand-control"
            onClick={replay}
            aria-label="Replay emblem formation"
          >
            <RotateCcw className="size-4" />
            Replay
          </button>
          <button
            type="button"
            className="ao-brand-control"
            onClick={() => {
              window.clearTimeout(timer.current)
              setView(assembled)
            }}
            aria-label="Skip emblem animation"
          >
            <SkipForward className="size-4" />
            Skip
          </button>
        </div>
      )}
    </div>
  )
}
