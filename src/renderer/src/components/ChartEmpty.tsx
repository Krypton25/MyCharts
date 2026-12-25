import { useEffect, useState } from 'react'
import { t } from '../i18n'

const PATIENCE_MS = 300 // a load from the cache is over before

// In the middle of a chart without bars: it loads, or why it could not and a button to try again (it also does by
// itself from time to time, lib/useCandles.ts)
function ChartEmpty({
  error,
  loading,
  onRetry
}: {
  error: string | null
  loading: boolean
  onRetry: () => void
}): React.JSX.Element | null {
  const [late, setLate] = useState(false)
  useEffect(() => {
    const id = window.setTimeout(() => setLate(true), PATIENCE_MS)
    return () => window.clearTimeout(id)
  }, [])
  if (!error) return late ? <div className="chart-empty">{t('loading')}</div> : null
  return (
    <div className="chart-empty">
      <b>{t('loadError')}</b>
      <span>{error}</span>
      <button type="button" className="pill" disabled={loading} onClick={onRetry}>
        {t(loading ? 'loading' : 'retry')}
      </button>
    </div>
  )
}

export default ChartEmpty
