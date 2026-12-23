import { useLocation } from "@tanstack/react-router"
import { useCallback } from "react"

// Scope links to the rendered, authorized record. A hash never loads a record.
export function useEvidenceTarget() {
  const hash = useLocation({ select: (location) => location.hash })
  const focus = useCallback((el: HTMLElement | null) => {
    if (el) {
      el.focus({ preventScroll: true })
      el.scrollIntoView({ block: "center" })
    }
  }, [])
  function target(id: string) {
    return {
      id,
      "data-evidence": hash === id ? "selected" : undefined,
      tabIndex: -1,
      ref: hash === id ? focus : undefined,
    }
  }
  return {
    target,
    tab: hash.startsWith("inspection-")
      ? "inspections"
      : hash.startsWith("preventive_schedule-")
        ? "preventive"
        : "work-orders",
  }
}
