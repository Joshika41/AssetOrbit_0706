import {
  AlertTriangle,
  CheckCircle2,
  Info,
  MinusCircle,
  XCircle,
} from "lucide-react"

import { Badge } from "@/components/ui/badge"
import { cn } from "@/lib/utils"

export type SemanticStatus =
  | "ready"
  | "attention"
  | "critical"
  | "info"
  | "neutral"

const STATUS_CONFIG: Record<
  SemanticStatus,
  {
    icon: React.FC<React.SVGProps<SVGSVGElement>>
    variant: "ready" | "attention" | "critical" | "info" | "secondary"
  }
> = {
  ready: { icon: CheckCircle2, variant: "ready" },
  attention: { icon: AlertTriangle, variant: "attention" },
  critical: { icon: XCircle, variant: "critical" },
  info: { icon: Info, variant: "info" },
  neutral: { icon: MinusCircle, variant: "secondary" },
}

interface StatusBadgeProps {
  status: SemanticStatus
  label: string
  className?: string
}

export function StatusBadge({ status, label, className }: StatusBadgeProps) {
  const { icon: Icon, variant } = STATUS_CONFIG[status]

  return (
    <Badge
      variant={variant}
      className={cn("h-[22px] gap-1.5 px-2.5 text-xs font-semibold", className)}
    >
      <Icon className="size-3 shrink-0" aria-hidden="true" />
      <span>{label}</span>
    </Badge>
  )
}
