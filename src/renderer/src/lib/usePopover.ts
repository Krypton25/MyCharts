import { useRef, useState } from 'react'
import { useDismiss } from './useDismiss'
import { useKeepInView } from './useKeepInView'

// Open/closed state of a small menu that closes on a click outside or on Escape
export function usePopover(): {
  open: boolean
  setOpen: (v: boolean) => void
  ref: React.RefObject<HTMLDivElement | null>
  popRef: React.RefObject<HTMLDivElement | null> // put it on the floating part: it is kept inside the window
} {
  const [open, setOpen] = useState(false)
  const ref = useRef<HTMLDivElement>(null)
  const popRef = useRef<HTMLDivElement>(null)
  useKeepInView(popRef, open)
  useDismiss(ref, open, () => setOpen(false))
  return { open, setOpen, ref, popRef }
}
