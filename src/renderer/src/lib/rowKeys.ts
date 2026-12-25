import type { KeyboardEvent } from 'react'

// A row that opens something, with the keyboard too: Tab reaches it, Enter opens it, the arrows go to the next ones
export const rowKeys = (
  open: () => void
): { tabIndex: 0; onKeyDown: (e: KeyboardEvent<HTMLElement>) => void } => ({
  tabIndex: 0,
  onKeyDown: (e) => {
    if (e.target !== e.currentTarget) return
    if (e.key === 'Enter') open()
    else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      let el: Element | null = e.currentTarget
      do el = e.key === 'ArrowDown' ? el.nextElementSibling : el.previousElementSibling
      while (el && (el as HTMLElement).tabIndex !== 0)
      ;(el as HTMLElement | null)?.focus()
    } else return
    e.preventDefault()
    e.stopPropagation()
  }
})
