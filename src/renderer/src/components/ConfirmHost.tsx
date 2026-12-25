import { useEffect, useRef, useSyncExternalStore } from 'react'
import { t } from '../i18n'

// A confirmation box drawn with the app's colors (window.confirm opens a white system box).
// askConfirm() returns a promise; <ConfirmHost /> is mounted once in App and shows the question.

interface Question {
  text: string
  yes: string
  danger: boolean
  notice: boolean // just something to read: one button, no "Cancel"
  resolve: (ok: boolean) => void
}

let current: Question | null = null
const listeners = new Set<() => void>()
const emit = (): void => listeners.forEach((l) => l())

export function askConfirm(
  text: string,
  opts: { yes?: string; danger?: boolean; notice?: boolean } = {}
): Promise<boolean> {
  return new Promise((resolve) => {
    current?.resolve(false) // only one question at a time: an older one is answered "no"
    current = {
      text,
      yes: opts.yes ?? t('confirmYes'),
      danger: opts.danger ?? true,
      notice: opts.notice ?? false,
      resolve
    }
    emit()
  })
}

// A message with a single button: nothing to decide, but the app must not stay silent
export function showNotice(text: string): void {
  void askConfirm(text, { yes: t('confirmOk'), danger: false, notice: true })
}

function answer(ok: boolean): void {
  const q = current
  current = null
  emit()
  q?.resolve(ok)
}

function subscribe(l: () => void): () => void {
  listeners.add(l)
  return () => listeners.delete(l)
}

function ConfirmHost(): React.JSX.Element | null {
  const q = useSyncExternalStore(subscribe, () => current)
  const yesRef = useRef<HTMLButtonElement>(null)
  useEffect(() => {
    if (!q) return
    yesRef.current?.focus()
    const onKey = (e: KeyboardEvent): void => {
      if (e.key === 'Escape') {
        e.stopPropagation()
        answer(false)
      }
    }
    window.addEventListener('keydown', onKey, true)
    return () => window.removeEventListener('keydown', onKey, true)
  }, [q])
  if (!q) return null
  return (
    <div
      className="modal-backdrop confirm-backdrop"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) answer(false)
      }}
    >
      <div className="modal confirm-box" role="alertdialog" aria-label={q.text}>
        {/* paragraphs: a blank line splits the text; a line that looks like a command is shown in a code block */}
        <div className="confirm-text">
          {q.text.split(/\n\s*\n/).map((para, i) =>
            /^(winget|npm|brew|choco|scoop|curl|sudo)\s/.test(para.trim()) ? (
              <pre key={i} className="confirm-cmd">
                {para.trim()}
              </pre>
            ) : (
              <p key={i}>{para}</p>
            )
          )}
        </div>
        <div className="confirm-actions">
          {!q.notice && (
            <button className="pill" onClick={() => answer(false)}>
              {t('wlCancel')}
            </button>
          )}
          <button
            ref={yesRef}
            className={'pill' + (q.danger ? ' danger' : ' on')}
            onClick={() => answer(true)}
          >
            {q.yes}
          </button>
        </div>
      </div>
    </div>
  )
}

export default ConfirmHost
