import { useNavigate } from "@tanstack/react-router"
import {
  AlertCircle,
  Camera,
  Keyboard,
  Loader2,
  QrCode,
  Upload,
} from "lucide-react"
import { useCallback, useEffect, useRef, useState } from "react"

import { AssetsService } from "@/client"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { useOrganization } from "@/contexts/OrganizationContext"
import {
  decodeQrFromCanvas,
  decodeQrFromImageFile,
  parseAssetQrPayload,
} from "@/lib/qrScanner"

type ScanTab = "camera" | "upload" | "manual"

export function ScanAssetDialog() {
  const navigate = useNavigate()
  const { activeOrg } = useOrganization()
  const orgId = activeOrg?.id ?? ""

  const [open, setOpen] = useState(false)
  const [tab, setTab] = useState<ScanTab>("camera")
  const [cameraState, setCameraState] = useState<
    "idle" | "starting" | "active" | "error"
  >("idle")
  const [cameraError, setCameraError] = useState<string | null>(null)
  const [manualInput, setManualInput] = useState("")
  const [statusError, setStatusError] = useState<string | null>(null)
  const [isResolving, setIsResolving] = useState(false)

  const videoRef = useRef<HTMLVideoElement | null>(null)
  const canvasRef = useRef<HTMLCanvasElement | null>(null)
  const streamRef = useRef<MediaStream | null>(null)
  const timerRef = useRef<number | null>(null)
  const lastDecodedRef = useRef<{ value: string; at: number } | null>(null)

  const stopCamera = useCallback(() => {
    if (timerRef.current !== null) {
      window.clearInterval(timerRef.current)
      timerRef.current = null
    }
    if (streamRef.current) {
      for (const track of streamRef.current.getTracks()) {
        track.stop()
      }
      streamRef.current = null
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null
    }
    setCameraState("idle")
  }, [])

  const resolvePayload = useCallback(
    async (raw: string) => {
      setStatusError(null)
      const parsed = parseAssetQrPayload(raw)
      if (parsed.kind === "invalid") {
        setStatusError(parsed.reason)
        return
      }
      if (!orgId) {
        setStatusError(
          "Select an active organization before scanning an asset.",
        )
        return
      }

      setIsResolving(true)
      try {
        let targetAssetId: string | null = null

        if (parsed.kind === "asset_id") {
          const res = await AssetsService.getAsset({
            path: { org_id: orgId, asset_id: parsed.value },
          })
          targetAssetId = res.data.id
        } else {
          const res = await AssetsService.listAssets({
            path: { org_id: orgId },
            query: { q: parsed.value, limit: 10 },
          })
          const match = res.data.data.find(
            (a) => a.asset_code.toUpperCase() === parsed.value.toUpperCase(),
          )
          if (!match) {
            setStatusError(
              `No accessible asset with code "${parsed.value}" found in ${activeOrg?.name ?? "the active organization"}.`,
            )
            return
          }
          targetAssetId = match.id
        }

        if (targetAssetId) {
          stopCamera()
          setOpen(false)
          setManualInput("")
          setStatusError(null)
          void navigate({
            to: "/assets/$assetId",
            params: { assetId: targetAssetId },
          })
        }
      } catch {
        setStatusError(
          "Asset not found or you are not authorized to access it in the active organization.",
        )
      } finally {
        setIsResolving(false)
      }
    },
    [activeOrg?.name, navigate, orgId, stopCamera],
  )

  // Camera lifecycle: starts only when dialog is open on Camera tab; always releases on exit.
  useEffect(() => {
    if (!open || tab !== "camera") {
      stopCamera()
      return
    }

    let cancelled = false
    setCameraError(null)
    setStatusError(null)

    const start = async () => {
      if (
        typeof navigator === "undefined" ||
        !navigator.mediaDevices?.getUserMedia
      ) {
        setCameraState("error")
        setCameraError(
          "Camera scanning is unavailable in this browser or context. Use Upload image or Manual code instead.",
        )
        return
      }

      setCameraState("starting")
      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: { ideal: "environment" } },
          audio: false,
        })
        if (cancelled) {
          for (const track of stream.getTracks()) track.stop()
          return
        }
        streamRef.current = stream
        const video = videoRef.current
        if (!video) return
        video.srcObject = stream
        await video.play()
        setCameraState("active")

        timerRef.current = window.setInterval(() => {
          const v = videoRef.current
          const c = canvasRef.current
          if (!v || !c || v.readyState < 2) return
          const scale = Math.min(1, 640 / Math.max(v.videoWidth, v.videoHeight))
          c.width = Math.max(1, Math.round(v.videoWidth * scale))
          c.height = Math.max(1, Math.round(v.videoHeight * scale))
          const ctx = c.getContext("2d", { willReadFrequently: true })
          if (!ctx) return
          ctx.drawImage(v, 0, 0, c.width, c.height)

          void decodeQrFromCanvas(c).then((raw) => {
            if (!raw) return
            const now = Date.now()
            const last = lastDecodedRef.current
            if (last && last.value === raw && now - last.at < 2500) return
            lastDecodedRef.current = { value: raw, at: now }
            void resolvePayload(raw)
          })
        }, 250)
      } catch (err) {
        if (cancelled) return
        setCameraState("error")
        const isDenied =
          err instanceof DOMException && err.name === "NotAllowedError"
        setCameraError(
          isDenied
            ? "Camera permission was denied. Allow camera access in your browser settings, or use Upload image / Manual code."
            : "Unable to access a camera on this device. Use Upload image or Manual code instead.",
        )
      }
    }

    void start()
    return () => {
      cancelled = true
      stopCamera()
    }
  }, [open, tab, resolvePayload, stopCamera])

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    e.target.value = ""
    if (!file) return
    setStatusError(null)
    if (!/^image\/(png|jpeg|webp)$/i.test(file.type)) {
      setStatusError("Upload a PNG, JPEG, or WebP image containing a QR code.")
      return
    }
    if (file.size > 10 * 1024 * 1024) {
      setStatusError("Image exceeds the 10 MB limit.")
      return
    }

    setIsResolving(true)
    try {
      const raw = await decodeQrFromImageFile(file)
      if (!raw) {
        setStatusError(
          "No readable QR code found in this image. Try a clearer photo or enter the asset code manually.",
        )
        return
      }
      await resolvePayload(raw)
    } catch {
      setStatusError("Unable to read the selected image file.")
    } finally {
      setIsResolving(false)
    }
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!next) {
          stopCamera()
          setStatusError(null)
        }
        setOpen(next)
      }}
    >
      <DialogTrigger asChild>
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="ao-scan-trigger h-9 gap-1.5 px-2.5 text-xs font-semibold sm:px-3"
          aria-label="Scan asset QR code"
        >
          <QrCode className="size-4 text-primary" aria-hidden="true" />
          <span className="hidden sm:inline">Scan Asset</span>
        </Button>
      </DialogTrigger>

      <DialogContent className="sm:max-w-[460px]">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <QrCode className="size-5 text-primary" aria-hidden="true" />
            Scan Asset
          </DialogTitle>
          <DialogDescription>
            Open an authorized Digital Asset Passport via camera, QR image
            upload, or asset code.
          </DialogDescription>
        </DialogHeader>

        <Tabs
          value={tab}
          onValueChange={(v) => {
            setStatusError(null)
            setTab(v as ScanTab)
          }}
          className="space-y-4"
        >
          <TabsList className="grid w-full grid-cols-3 bg-muted/70 p-1">
            <TabsTrigger value="camera" className="gap-1.5 text-xs">
              <Camera className="size-3.5" aria-hidden="true" />
              Camera
            </TabsTrigger>
            <TabsTrigger value="upload" className="gap-1.5 text-xs">
              <Upload className="size-3.5" aria-hidden="true" />
              Upload
            </TabsTrigger>
            <TabsTrigger value="manual" className="gap-1.5 text-xs">
              <Keyboard className="size-3.5" aria-hidden="true" />
              Code
            </TabsTrigger>
          </TabsList>

          {/* Camera tab */}
          <TabsContent value="camera" className="space-y-3">
            <div className="relative flex aspect-square max-h-[280px] w-full items-center justify-center overflow-hidden rounded-xl border border-border bg-muted/40">
              <video
                ref={videoRef}
                muted
                playsInline
                className={
                  cameraState === "active" ? "size-full object-cover" : "hidden"
                }
              />
              <canvas ref={canvasRef} className="hidden" />

              {cameraState === "active" ? (
                <div
                  className="pointer-events-none absolute inset-8 rounded-xl border-2 border-primary/80 shadow-[0_0_0_9999px_rgba(8,14,28,0.45)]"
                  aria-hidden="true"
                />
              ) : cameraState === "starting" ? (
                <div className="flex flex-col items-center gap-2 text-xs text-muted-foreground">
                  <Loader2 className="size-6 animate-spin text-primary" />
                  Starting camera…
                </div>
              ) : (
                <div className="flex max-w-[30ch] flex-col items-center gap-2 px-4 text-center text-xs text-muted-foreground">
                  <Camera className="size-7 opacity-60" aria-hidden="true" />
                  <p>
                    {cameraError ?? "Point your camera at an asset QR label."}
                  </p>
                </div>
              )}
            </div>
            <p className="text-[11px] text-muted-foreground">
              Camera video stays on your device. Only authorized AssetOrbit
              passport links and asset codes are accepted.
            </p>
          </TabsContent>

          {/* Upload QR image tab */}
          <TabsContent value="upload" className="space-y-3">
            <div className="flex flex-col items-center justify-center gap-3 rounded-xl border border-dashed border-border bg-muted/25 px-4 py-8 text-center">
              <Upload
                className="size-7 text-muted-foreground"
                aria-hidden="true"
              />
              <div className="space-y-1">
                <Label
                  htmlFor="qr-image-upload"
                  className="cursor-pointer text-sm font-semibold text-primary hover:underline"
                >
                  Choose QR code image
                </Label>
                <p className="text-xs text-muted-foreground">
                  PNG, JPEG, or WebP (max 10 MB). Decoded locally in browser.
                </p>
              </div>
              <input
                id="qr-image-upload"
                type="file"
                accept="image/png,image/jpeg,image/webp"
                className="sr-only"
                onChange={(e) => void handleFileChange(e)}
                disabled={isResolving}
              />
            </div>
          </TabsContent>

          {/* Manual asset code / pasted URL tab */}
          <TabsContent value="manual" className="space-y-3">
            <form
              onSubmit={(e) => {
                e.preventDefault()
                void resolvePayload(manualInput)
              }}
              className="space-y-3"
            >
              <div className="space-y-1.5">
                <Label htmlFor="manual-asset-code">
                  Asset code or passport link
                </Label>
                <Input
                  id="manual-asset-code"
                  placeholder="e.g. AST-CNC-001"
                  value={manualInput}
                  onChange={(e) => {
                    setManualInput(e.target.value)
                    if (statusError) setStatusError(null)
                  }}
                  autoComplete="off"
                  autoCapitalize="characters"
                  className="orbital-mono"
                  required
                />
              </div>
              <Button
                type="submit"
                className="w-full"
                disabled={isResolving || !manualInput.trim()}
              >
                {isResolving ? (
                  <>
                    <Loader2 className="mr-1.5 size-4 animate-spin" />
                    Resolving asset…
                  </>
                ) : (
                  "Open Digital Asset Passport"
                )}
              </Button>
            </form>
          </TabsContent>
        </Tabs>

        {isResolving && tab !== "manual" ? (
          <div
            role="status"
            className="flex items-center gap-2 rounded-lg border border-primary/25 bg-primary/5 px-3 py-2 text-xs text-foreground"
          >
            <Loader2 className="size-3.5 animate-spin text-primary" />
            Verifying authorized asset identity…
          </div>
        ) : null}

        {statusError ? (
          <div
            role="alert"
            className="flex items-start gap-2 rounded-lg border border-critical-border bg-critical-bg px-3 py-2.5 text-xs text-critical"
          >
            <AlertCircle
              className="mt-0.5 size-4 shrink-0"
              aria-hidden="true"
            />
            <span>{statusError}</span>
          </div>
        ) : null}
      </DialogContent>
    </Dialog>
  )
}
