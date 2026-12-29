import { Trash2 } from "lucide-react"
import { useRef, useState } from "react"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog"
import { LoadingButton } from "@/components/ui/loading-button"
import { extractErrorMessage } from "@/utils"

export function ConfirmRemoval({
  label,
  name,
  consequence,
  confirm,
  disabled,
}: {
  label: string
  name: string
  consequence: string
  confirm: () => Promise<unknown>
  disabled: boolean
}) {
  const [open, setOpen] = useState(false)
  const [pending, setPending] = useState(false)
  const [error, setError] = useState("")
  const busy = useRef(false)
  const cancel = useRef<HTMLButtonElement>(null)
  const fallback = useRef<HTMLElement | null>(null)
  const trigger = useRef<HTMLButtonElement>(null)

  async function remove() {
    if (busy.current) return
    busy.current = true
    setPending(true)
    setError("")
    try {
      await confirm()
      setOpen(false)
    } catch (err) {
      setError(
        err instanceof Error
          ? extractErrorMessage(err)
          : "The record could not be removed.",
      )
    } finally {
      busy.current = false
      setPending(false)
    }
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (busy.current) return
        if (next) {
          setError("")
          fallback.current = document.querySelector(
            '[role="tab"][aria-selected="true"]',
          )
        }
        setOpen(next)
      }}
    >
      <DialogTrigger asChild>
        <Button
          ref={trigger}
          variant="ghost"
          size="icon-sm"
          disabled={disabled}
          aria-label={label}
          className="text-muted-foreground hover:text-critical"
        >
          <Trash2 className="size-4" aria-hidden="true" />
        </Button>
      </DialogTrigger>
      <DialogContent
        role="alertdialog"
        onOpenAutoFocus={(event) => {
          event.preventDefault()
          cancel.current?.focus()
        }}
        onCloseAutoFocus={(event) => {
          event.preventDefault()
          if (trigger.current?.isConnected && !trigger.current.disabled)
            trigger.current.focus()
          else fallback.current?.focus()
        }}
        onInteractOutside={(event) => event.preventDefault()}
      >
        <DialogHeader>
          <DialogTitle>
            {label.startsWith("Remove") ? "Remove" : "Delete"} {name}?
          </DialogTitle>
          <DialogDescription>{consequence}</DialogDescription>
        </DialogHeader>
        {error && (
          <p role="alert" className="text-sm text-critical">
            {error}
          </p>
        )}
        <DialogFooter>
          <Button
            ref={cancel}
            variant="outline"
            disabled={pending}
            onClick={() => setOpen(false)}
          >
            Cancel
          </Button>
          <LoadingButton
            variant="destructive"
            loading={pending}
            onClick={() => void remove()}
          >
            {label.startsWith("Remove") ? "Remove" : "Delete"}
          </LoadingButton>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
