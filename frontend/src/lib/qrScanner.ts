import jsQR from "jsqr"

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const ASSET_CODE_REGEX = /^[A-Za-z0-9][A-Za-z0-9_-]{1,31}$/
const PASSPORT_PATH_REGEX =
  /^\/assets\/([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})\/?$/i

export type ParsedAssetQr =
  | { kind: "asset_id"; value: string }
  | { kind: "asset_code"; value: string }
  | { kind: "invalid"; reason: string }

/**
 * Returns the configured public HTTPS application origin for printed QR labels,
 * falling back to the current browser origin (never hardcoded localhost).
 */
export function getPublicAppOrigin(): string {
  const configured = import.meta.env.VITE_PUBLIC_APP_URL as string | undefined
  if (configured?.trim()) {
    try {
      const url = new URL(configured.trim())
      if (url.protocol === "https:" || url.protocol === "http:") {
        return url.origin
      }
    } catch {
      // Fall back to window origin if env value is invalid.
    }
  }
  return typeof window !== "undefined" ? window.location.origin : ""
}

/**
 * Builds the authorized Digital Asset Passport URL encoded in printable QR labels.
 */
export function buildAssetPassportUrl(assetId: string): string {
  const origin = getPublicAppOrigin()
  return `${origin}/assets/${assetId}`
}

/**
 * Strictly validates QR code payloads or manual entries.
 * Rejects foreign URLs, non-http schemes, and malformed strings to prevent open redirects.
 */
export function parseAssetQrPayload(
  rawInput: string,
  allowedOrigins: string[] = getAllowedOrigins(),
): ParsedAssetQr {
  const trimmed = rawInput.trim()
  if (!trimmed) {
    return { kind: "invalid", reason: "QR code or asset code is empty." }
  }
  if (trimmed.length > 512) {
    return {
      kind: "invalid",
      reason: "Scanned payload exceeds the maximum allowed length.",
    }
  }

  // Reject unsafe schemes immediately (javascript:, data:, vbscript:, etc.)
  if (/^[a-z][a-z0-9+.-]*:/i.test(trimmed) && !/^https?:\/\//i.test(trimmed)) {
    return {
      kind: "invalid",
      reason:
        "Unsupported QR link scheme. Only AssetOrbit passport links or asset codes are accepted.",
    }
  }

  // Full HTTP(S) URL
  if (/^https?:\/\//i.test(trimmed)) {
    try {
      const parsed = new URL(trimmed)
      const isAllowedOrigin = allowedOrigins.some(
        (origin) => origin && parsed.origin === origin,
      )
      if (!isAllowedOrigin) {
        return {
          kind: "invalid",
          reason: `External link rejected (${parsed.hostname}). Only AssetOrbit passport QR codes are permitted.`,
        }
      }
      const match = parsed.pathname.match(PASSPORT_PATH_REGEX)
      if (!match) {
        return {
          kind: "invalid",
          reason:
            "This AssetOrbit link does not point to a valid Digital Asset Passport.",
        }
      }
      return { kind: "asset_id", value: match[1] }
    } catch {
      return { kind: "invalid", reason: "Malformed URL in QR code." }
    }
  }

  // Relative passport path
  if (trimmed.startsWith("/")) {
    const match = trimmed.match(PASSPORT_PATH_REGEX)
    if (!match) {
      return {
        kind: "invalid",
        reason:
          "Unrecognized path format. Expected /assets/<id> or an asset code.",
      }
    }
    return { kind: "asset_id", value: match[1] }
  }

  // Plain UUID
  if (UUID_REGEX.test(trimmed)) {
    return { kind: "asset_id", value: trimmed }
  }

  // Safe alphanumeric asset code (e.g. AST-CNC-001)
  if (ASSET_CODE_REGEX.test(trimmed)) {
    return { kind: "asset_code", value: trimmed.toUpperCase() }
  }

  return {
    kind: "invalid",
    reason:
      "Invalid asset identifier. Scan an AssetOrbit QR label or enter an asset code such as AST-CNC-001.",
  }
}

function getAllowedOrigins(): string[] {
  const origins = new Set<string>()
  if (typeof window !== "undefined") origins.add(window.location.origin)
  const publicOrigin = getPublicAppOrigin()
  if (publicOrigin) origins.add(publicOrigin)
  return Array.from(origins)
}

interface BarcodeDetectorLike {
  detect(source: ImageBitmapSource): Promise<Array<{ rawValue?: string }>>
}

function getNativeBarcodeDetector(): BarcodeDetectorLike | null {
  if (typeof window === "undefined") return null
  const Ctor = (
    window as unknown as {
      BarcodeDetector?: new (opts: { formats: string[] }) => BarcodeDetectorLike
    }
  ).BarcodeDetector
  if (!Ctor) return null
  try {
    return new Ctor({ formats: ["qr_code"] })
  } catch {
    return null
  }
}

/**
 * Decodes a single video frame into a raw QR string using BarcodeDetector when available,
 * falling back to jsQR via an offscreen canvas.
 */
export async function decodeQrFromCanvas(
  canvas: HTMLCanvasElement,
): Promise<string | null> {
  const ctx = canvas.getContext("2d", { willReadFrequently: true })
  if (!ctx || canvas.width === 0 || canvas.height === 0) return null

  const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height)
  const result = jsQR(imageData.data, imageData.width, imageData.height, {
    inversionAttempts: "attemptBoth",
  })
  if (result?.data) return result.data

  const detector = getNativeBarcodeDetector()
  if (detector) {
    try {
      const detected = await detector.detect(canvas)
      return detected[0]?.rawValue ?? null
    } catch {
      return null
    }
  }
  return null
}

/**
 * Decodes a QR code from a user-selected image file (PNG, JPEG, WebP).
 */
export async function decodeQrFromImageFile(
  file: File,
): Promise<string | null> {
  const bitmap = await createImageBitmap(file)
  try {
    const canvas = document.createElement("canvas")
    const maxDim = 1280
    const scale = Math.min(1, maxDim / Math.max(bitmap.width, bitmap.height))
    canvas.width = Math.max(1, Math.round(bitmap.width * scale))
    canvas.height = Math.max(1, Math.round(bitmap.height * scale))
    const ctx = canvas.getContext("2d", { willReadFrequently: true })
    if (!ctx) return null
    ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height)
    return await decodeQrFromCanvas(canvas)
  } finally {
    bitmap.close()
  }
}
