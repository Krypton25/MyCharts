import { useEffect, useMemo, useSyncExternalStore } from 'react'
import { t, type TextKey } from '../i18n'
import { scanScript, type SuspectKind } from '../../../shared/scriptScan'
import { languageOf, runsAsCode } from '../../../shared/scriptLanguage'
import { useEscape } from '../lib/useDismiss'

// The code of a script someone else wrote, whole, with what the scan found in it and what a script can reach. Shown
// before an agent's script is saved, at its first run (main/indicators/scriptHolds.ts), and on demand from the script editor.

interface Review {
  name: string
  code: string
  intro: string
  yes?: string // missing: just something to read
  resolve: (ok: boolean) => void
}

let queue: Review[] = []
const listeners = new Set<() => void>()
const commit = (next: Review[]): void => {
  queue = next
  listeners.forEach((l) => l())
}
const subscribe = (l: () => void): (() => void) => {
  listeners.add(l)
  return () => listeners.delete(l)
}

export const askScriptReview = (r: Omit<Review, 'resolve'>): Promise<boolean> =>
  new Promise((resolve) => commit([...queue, { ...r, resolve }]))

const answer = (ok: boolean): void => {
  const [first, ...rest] = queue
  commit(rest)
  first?.resolve(ok)
}

const KIND_TEXT: Record<SuspectKind, TextKey> = {
  system: 'srSystem',
  modules: 'srModules',
  network: 'srNetwork',
  codeFromText: 'srCodeFromText',
  innards: 'srInnards',
  hidden: 'srHidden',
  storage: 'srStorage'
}

// What the scan found, by line; never « safe » when it found nothing
export function ScanResult({ code }: { code: string }): React.JSX.Element {
  const found = useMemo(() => scanScript(code), [code])
  if (found.length === 0) return <p className="ag-muted">{t('srNothing')}</p>
  return (
    <div className="sr-found">
      <strong>⚠ {t('srFound').replace('{n}', String(found.length))}</strong>
      <ul>
        {found.map((s) => (
          <li key={`${s.kind}|${s.word}|${s.line}`}>
            {t('srLine').replace('{n}', String(s.line))}: <code>{s.word}</code> —{' '}
            {t(KIND_TEXT[s.kind])}
          </li>
        ))}
      </ul>
    </div>
  )
}

// The first runs that wait for an answer in the main process: asked again at mount, the window may have opened later
function useHeldScripts(): void {
  useEffect(() => {
    if (window.api.remote) return
    const asked = new Set<string>()
    const look = (): void =>
      void window.api.heldScripts.list().then((list) =>
        list
          .filter((h) => !asked.has(h.id))
          .forEach((h) => {
            asked.add(h.id)
            void askScriptReview({
              name: '',
              code: h.code,
              intro: t('srFirstRun'),
              yes: t('srRunYes')
            }).then((ok) => window.api.heldScripts.answer(h.id, ok))
          })
      )
    look()
    return window.api.heldScripts.onAsk(look)
  }, [])
}

function ScriptReviewHost(): React.JSX.Element | null {
  useHeldScripts()
  const r = useSyncExternalStore(subscribe, () => queue[0])
  useEscape(r !== undefined, () => answer(false))
  if (!r) return null
  const raw = runsAsCode(r.code)
  const lang = languageOf(r.code)
  return (
    <div className="modal-backdrop confirm-backdrop">
      <div className="modal sr-box" role="alertdialog" aria-label={r.intro}>
        <p>
          {r.name && <strong>{r.name}: </strong>}
          {r.intro}
        </p>
        <p className="ag-muted">
          {t(raw ? (lang === 'pine' ? 'srNoVersion' : 'srProgram') : 'srPine')}
        </p>
        <ul className="sr-reach">
          <li>{t('srCannot')}</li>
          <li>{t('srCan')}</li>
        </ul>
        <ScanResult code={r.code} />
        <pre className="ag-code sr-code">
          {r.code.split('\n').map((line, i) => (
            <div key={i}>
              <span className="sr-num">{i + 1}</span>
              {line}
            </div>
          ))}
        </pre>
        <div className="confirm-actions">
          {r.yes && (
            <button className="pill" onClick={() => answer(false)}>
              {t('wlCancel')}
            </button>
          )}
          <button className="pill on" onClick={() => answer(true)}>
            {r.yes ?? t('confirmOk')}
          </button>
        </div>
      </div>
    </div>
  )
}

export default ScriptReviewHost
