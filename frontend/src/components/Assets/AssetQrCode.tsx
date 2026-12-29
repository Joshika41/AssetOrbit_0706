import "./asset-qr-print.css"
import { Printer } from "lucide-react"
import QRCode from "qrcode"
import { useEffect, useState } from "react"

import { Button } from "@/components/ui/button"
import { buildAssetPassportUrl } from "@/lib/qrScanner"

interface AssetQrCodeProps {
  assetId: string
  assetCode: string
}

/**
 * Offline QR code encoding only the authorized Digital Asset Passport URL.
 * Uses VITE_PUBLIC_APP_URL when configured for deployed HTTPS printable labels.
 * Contains no credentials or confidential asset data.
 */
export function AssetQrCode({ assetId, assetCode }: AssetQrCodeProps) {
  const [dataUrl, setDataUrl] = useState<string | null>(null)
  const passportUrl = buildAssetPassportUrl(assetId)

  useEffect(() => {
    let active = true
    QRCode.toDataURL(passportUrl, {
      width: 144,
      margin: 1,
      color: {
        dark: "#090E1A",
        light: "#FFFFFF",
      },
    })
      .then((url) => {
        if (active) setDataUrl(url)
      })
      .catch(() => {
        if (active) setDataUrl(null)
      })
    return () => {
      active = false
    }
  }, [passportUrl])

  return (
    <div className="asset-qr-label flex items-center gap-3">
      <div className="flex size-[72px] shrink-0 items-center justify-center overflow-hidden rounded-lg border border-border bg-white p-1">
        {dataUrl ? (
          <img
            src={dataUrl}
            alt={`QR code for ${assetCode} Digital Asset Passport`}
            className="size-full object-contain"
          />
        ) : (
          <span className="text-[10px] text-muted-foreground">QR</span>
        )}
      </div>
      <div className="space-y-1">
        <p className="hidden font-semibold print:block">AssetOrbit</p>
        <p className="hidden font-mono text-sm print:block">{assetCode}</p>
        <p className="text-xs font-semibold text-foreground print:hidden">
          Asset Identity
        </p>
        <p className="text-[11px] leading-snug text-muted-foreground">
          Scan to open authorized passport
        </p>
        <Button
          type="button"
          variant="ghost"
          size="sm"
          onClick={() => window.print()}
          className="h-6 px-2 text-[11px] text-primary print:hidden"
          disabled={!dataUrl}
        >
          <Printer className="size-3" aria-hidden="true" />
          Print label
        </Button>
      </div>
    </div>
  )
}
