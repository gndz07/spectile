import { type ReactNode, useLayoutEffect, useRef } from "react"
import { CloseIcon } from "./icons"
import { usePresence } from "./presence"

type DialogProps = {
  open: boolean
  onClose: () => void
  label: string
  className: string
  children: ReactNode
}

/**
 * A modal `<dialog>`: the browser traps focus and closes it on Escape; a click on the scrim
 * closes it too, and focus goes back to whatever was focused before it opened. A child marked
 * `data-autofocus` takes focus when it opens. The contents stay until the closing transition ends.
 */
export const Dialog = ({ open, onClose, label, className, children }: DialogProps) => {
  const ref = useRef<HTMLDialogElement>(null)
  const pressedScrim = useRef(false)
  const rendered = usePresence(open, ref)
  useLayoutEffect(() => {
    const dialog = ref.current
    if (!dialog || !open) return
    const opener = dialog.ownerDocument.activeElement as HTMLElement | null
    if (typeof dialog.showModal === "function") dialog.showModal()
    else dialog.setAttribute("open", "")
    dialog.querySelector<HTMLElement>("[data-autofocus]")?.focus()
    return () => {
      if (typeof dialog.close === "function") dialog.close()
      else dialog.removeAttribute("open")
      opener?.focus()
    }
  }, [open])
  return (
    <dialog
      ref={ref}
      aria-label={label}
      className={`spectile-overlay ${className}`}
      onClose={onClose}
      onPointerDown={(event) => {
        pressedScrim.current = event.target === event.currentTarget
      }}
      onClick={(event) => {
        // A text selection dragged out of a field ends on the scrim too, but didn't start there.
        if (event.target === event.currentTarget && pressedScrim.current) onClose()
      }}
    >
      {rendered && <div className="spectile-dialog-body">{children}</div>}
    </dialog>
  )
}

export const CloseButton = ({ onClick }: { onClick: () => void }) => (
  <button type="button" className="spectile-icon-button" aria-label="Close" onClick={onClick}>
    <CloseIcon />
  </button>
)
