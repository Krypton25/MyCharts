import { useEffect, useState } from 'react'
import { SOURCE_DOWN_AFTER, type SourceHealth } from '../../../shared/sourceHealth'
import { t } from '../i18n'

// A warning line for the data sources that keep failing (three times in a row or more): which host, since when,
// and the likely reason — an address that moved, a domain that is gone, a service that changed its answers.
// Polled every minute; nothing is shown while every source answers.
function reasonOf(h: SourceHealth): string {
  const e = (h.error ?? '').toLowerCase()
  if (h.status === 404 || h.status === 410) return t('srcMoved')
  if (h.status === 401 || h.status === 403) return t('srcRefused')
  if (h.status !== undefined && h.status >= 500) return t('srcServer')
  if (e.includes('enotfound') || e.includes('getaddrinfo') || e.includes('dns')) return t('srcGone')
  if (e.includes('not json') || e.includes('web page')) return t('srcChanged')
  if (e.includes('timeout') || e.includes('timed out') || e.includes('abort')) return t('srcSlow')
  return h.error ?? ''
}

function SourceHealthLine(): React.JSX.Element | null {
  const [down, setDown] = useState<SourceHealth[]>([])
  useEffect(() => {
    let alive = true
    const poll = (): void => {
      void window.api
        .sourcesHealth()
        .then((list) => {
          if (alive) setDown(list.filter((h) => h.failures >= SOURCE_DOWN_AFTER))
        })
        .catch(() => undefined)
    }
    poll()
    const id = window.setInterval(poll, 60_000)
    return () => {
      alive = false
      window.clearInterval(id)
    }
  }, [])
  if (down.length === 0) return null
  return (
    <div className="src-health" role="status">
      {down.map((h) => (
        <div key={h.host} title={h.error ?? ''}>
          ⚠ <b>{h.host}</b> {t('srcFailing').replace('{n}', String(h.failures))}
          {h.status ? ` (HTTP ${h.status})` : ''} — {reasonOf(h)}
          {h.host.includes('stlouisfed') && <> {t('srcFredKey')}</>}
        </div>
      ))}
    </div>
  )
}

export default SourceHealthLine
