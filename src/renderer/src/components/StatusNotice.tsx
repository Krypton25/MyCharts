import { useEffect, useRef, useState } from 'react'
import { t } from '../i18n'
import { useDismiss } from '../lib/useDismiss'
import { useKeepInView } from '../lib/useKeepInView'

// Messages of the active chart, in the tab bar (top right): a short "Loading…" while it loads, otherwise a ⚠ in a
// triangle when there is an error or warning. A new message shows itself in a bubble for a few seconds; a click on
// the ⚠ opens the full list.
interface StatusNoticeProps {
  busy: string | null // loading text, shown as is
  error: string | null // red triangle
  warnings: string[] // amber triangle
}

const TOAST_MS = 5000

function StatusNotice({ busy, error, warnings }: StatusNoticeProps): React.JSX.Element | null {
  const messages = error !== null ? [error, ...warnings] : warnings
  const key = messages.join('\n')
  const [open, setOpen] = useState(false)
  const [toast, setToast] = useState(false)
  const ref = useRef<HTMLSpanElement>(null)
  const popRef = useRef<HTMLDivElement>(null)
  useDismiss(ref, open, () => setOpen(false))
  useKeepInView(popRef, open || toast)

  // a new set of messages pops up on its own, then fades away
  useEffect(() => {
    if (key === '') {
      setToast(false)
      return
    }
    setToast(true)
    const id = window.setTimeout(() => setToast(false), TOAST_MS)
    return () => window.clearTimeout(id)
  }, [key])

  if (busy !== null) return <span className="status-busy">{busy}</span>
  if (messages.length === 0) return null
  const shown = open || toast
  return (
    <span className="status-notice" ref={ref}>
      <button
        className={'icon-btn status-tri' + (error !== null ? ' err' : '')}
        title={t('statusTip')}
        aria-expanded={open}
        onClick={() => {
          setToast(false)
          setOpen((v) => !v)
        }}
      >
        <svg width="16" height="16" viewBox="0 0 24 24" aria-hidden>
          <path d="M12 3 22 20H2Z" fill="currentColor" />
          <path d="M12 9.5v5M12 17.2v.3" stroke="#131722" strokeWidth="2.2" strokeLinecap="round" />
        </svg>
        {messages.length > 1 && <span className="status-count">{messages.length}</span>}
      </button>
      {shown && (
        <div className={'status-pop' + (toast && !open ? ' toast' : '')} ref={popRef}>
          {messages.map((m, i) => (
            <div key={i} className={'status-line' + (i === 0 && error !== null ? ' err' : '')}>
              {m}
            </div>
          ))}
        </div>
      )}
    </span>
  )
}

export default StatusNotice
