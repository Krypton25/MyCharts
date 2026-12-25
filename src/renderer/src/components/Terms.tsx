import { useState } from 'react'
import { createPortal } from 'react-dom'
import { t } from '../i18n'
import { usePref } from '../lib/usePref'
import FloatingWindow from './FloatingWindow'
import KeysOffer from './KeysOffer'
import TERMS from '../../../../TERMS.md?raw'
import { SOURCE_URL } from '../../../shared/project'

// TERMS.md, shipped in the app so that it can be read offline. Some sources ask an app that offers their data for such an
// agreement with the people who use it.
const VERSION = /^Last updated: (.+?)\.?$/m.exec(TERMS)?.[1] ?? ''
const SEEN_PREF = 'termsSeen' // the version accepted: the notice comes back when the text changes

// The few marks the file uses: headings, lists, tables, bold, code and links
function inline(text: string): React.ReactNode[] {
  return text.split(/(\*\*[^*]+\*\*|`[^`]+`|\[[^\]]+\]\([^)]+\))/).map((part, i) => {
    const link = /^\[([^\]]+)\]\(([^)]+)\)$/.exec(part)
    if (link) {
      const href = link[2].startsWith('http') ? link[2] : `${SOURCE_URL}/blob/main/${link[2]}`
      return (
        <a key={i} href={href} target="_blank" rel="noreferrer">
          {link[1]}
        </a>
      )
    }
    if (part.startsWith('**')) return <b key={i}>{part.slice(2, -2)}</b>
    if (part.startsWith('`')) return <code key={i}>{part.slice(1, -1)}</code>
    return part
  })
}
function block(text: string, i: number): React.ReactNode {
  const lines = text.split('\n')
  if (text.startsWith('# ')) return null // the title of the window
  if (text.startsWith('## ')) return <h3 key={i}>{inline(text.slice(3))}</h3>
  if (text.startsWith('|')) {
    const [head, , ...rows] = lines.map((l) => l.split('|').slice(1, -1))
    return (
      <table key={i}>
        <thead>
          <tr>
            {head.map((c) => (
              <th key={c}>{inline(c.trim())}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r[0]}>
              {r.map((c, k) => (
                <td key={k}>{inline(c.trim())}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    )
  }
  if (/^\d+\. /.test(text))
    return (
      <ol key={i}>
        {text.split(/\n(?=\d+\. )/).map((item) => (
          <li key={item}>{inline(item.replace(/^\d+\. /, '').replace(/\s*\n\s*/g, ' '))}</li>
        ))}
      </ol>
    )
  return <p key={i}>{inline(lines.join(' '))}</p>
}

export function TermsLink(): React.JSX.Element {
  const [open, setOpen] = useState(false)
  return (
    <>
      <button className="link-btn" onClick={() => setOpen(true)}>
        {t('termsTitle')}
      </button>
      {open &&
        createPortal(
          <FloatingWindow
            title={t('termsTitle')}
            anchor={{ x: window.innerWidth / 2 - 330, y: 70 }}
            onClose={() => setOpen(false)}
          >
            <div className="terms-doc">
              {TERMS.trim()
                .split(/\n{2,}/)
                .map(block)}
            </div>
          </FloatingWindow>,
          document.body
        )}
    </>
  )
}

// First start of a profile, or a new version of the terms
export function TermsNotice(): React.JSX.Element | null {
  const [seen, setSeen, ready] = usePref<string>(SEEN_PREF, '')
  if (!ready) return null
  if (seen === VERSION) return <KeysOffer />
  return (
    <div className="prebuild terms-notice">
      <b>{t('termsTitle')}</b>
      <span className="wl-hint small">{t('termsNotice')}</span>
      <span className="terms-actions">
        <TermsLink />
        <button className="pill on" onClick={() => setSeen(VERSION)}>
          {t('termsOk')}
        </button>
      </span>
    </div>
  )
}
