import { useCallback, useEffect, useState } from 'react'
import type { IexHistory, IexStatus } from '../../../shared/iex'
import { t } from '../i18n'
import SettingHeader from './SettingHeader'

const POLL_MS = 500
const MODES: IexHistory[] = ['demand', 'all']
const megabytes = (bytes: number): string =>
  `${bytes > 0 ? Math.max(1, Math.round(bytes / 1e6)) : 0} MB`

// Free US stocks: the days a chart needs, or the whole history, after its size was told
function IexHistorySection(): React.JSX.Element | null {
  const [status, setStatus] = useState<IexStatus | null>(null)
  const [asked, setAsked] = useState(false)
  const refresh = useCallback(async (): Promise<void> => {
    setStatus(await window.api.iex.status())
  }, [])
  useEffect(() => {
    void refresh()
  }, [refresh])
  const running = status?.running === true
  useEffect(() => {
    if (!running) return
    const id = window.setInterval(() => void refresh(), POLL_MS)
    return () => window.clearInterval(id)
  }, [running, refresh])
  if (!status) return null

  const apply = async (history: IexHistory): Promise<void> => {
    setAsked(false)
    setStatus(await window.api.iex.setHistory(history))
  }
  const pick = (history: IexHistory): void =>
    history === 'all' && status.leftBytes > 0 ? setAsked(true) : void apply(history)
  const left = megabytes(status.leftBytes)
  const done = `${status.stored} / ${status.days}`

  return (
    <div className="setting">
      <SettingHeader title={t('iexTitle')} info={t('iexInfo')} />
      <div className="segmented">
        {MODES.map((m) => (
          <button
            key={m}
            type="button"
            className={'seg-btn' + (status.history === m ? ' active' : '')}
            aria-pressed={status.history === m}
            onClick={() => pick(m)}
          >
            {t(m === 'all' ? 'iexAll' : 'iexDemand')}
          </button>
        ))}
      </div>
      {asked && (
        <div className="iex-ask">
          <span>{t('iexAsk').replace('{size}', left)}</span>
          <button type="button" className="pill" onClick={() => void apply('all')}>
            {t('iexDownload')}
          </button>
          <button type="button" className="pill" onClick={() => setAsked(false)}>
            {t('iexCancel')}
          </button>
        </div>
      )}
      {running && status.days > 0 ? (
        <div className="hb-progress" role="progressbar" aria-label={t('iexTitle')}>
          <div className="hb-progress-bar">
            <span style={{ width: `${(100 * status.stored) / status.days}%` }} />
          </div>
          <span className="hb-progress-text">
            {t('iexProgress').replace('{done}', done).replace('{size}', left)}
          </span>
        </div>
      ) : (
        <div className="wl-hint small">
          {status.error ??
            t('iexStored').replace('{done}', done).replace('{size}', megabytes(status.storedBytes))}
        </div>
      )}
    </div>
  )
}

export default IexHistorySection
