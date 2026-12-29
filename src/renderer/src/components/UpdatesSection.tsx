import { useCallback, useEffect, useState } from 'react'
import { SOURCE_URL } from '../../../shared/project'
import type { UpdateStatus } from '../../../shared/updates'
import { t } from '../i18n'
import { blockId } from '../lib/settingsBlocks'
import SettingHeader from './SettingHeader'

const POLL_MS = 400
const megabytes = (bytes: number): string => `${Math.round(bytes / 1e6)} MB`

// Settings > System: is a newer version published, its download, its installation (main/updates.ts)
function UpdatesSection(): React.JSX.Element {
  const [status, setStatus] = useState<UpdateStatus | null>(null)
  const refresh = useCallback(async (): Promise<void> => {
    setStatus(await window.api.updates.status())
  }, [])
  useEffect(() => {
    void refresh()
    return window.api.updates.onChanged(setStatus)
  }, [refresh])
  const busy = status?.step === 'checking' || status?.step === 'downloading'
  useEffect(() => {
    if (!busy) return
    const id = window.setInterval(() => void refresh(), POLL_MS)
    return () => window.clearInterval(id)
  }, [busy, refresh])
  // the block is there at once: the Settings may open at it
  if (!status)
    return (
      <div className="setting" id={blockId('updates')}>
        <SettingHeader title={t('setUpdates')} info={t('updInfo')} />
      </div>
    )

  const { step, size, received } = status
  const run = (action: () => Promise<UpdateStatus>): void => void action().then(setStatus)
  const check = (): void => {
    setStatus({ ...status, step: 'checking', error: null })
    run(window.api.updates.check)
  }
  const version = status.version ?? ''

  return (
    <div className="setting" id={blockId('updates')}>
      <SettingHeader title={t('setUpdates')} info={t('updInfo')} />
      <div className="wl-hint">
        {t('updInstalled').replace('{v}', __APP_VERSION__)}
        {step === 'current' && ` · ${t('updCurrent')}`}
        {version && ` · ${t('updFound').replace('{v}', version)}`}
      </div>
      {step === 'downloading' && (
        <div className="hb-progress" role="progressbar" aria-label={t('setUpdates')}>
          <div className="hb-progress-bar">
            <span style={{ width: `${size > 0 ? (100 * received) / size : 0}%` }} />
          </div>
          <span className="hb-progress-text">{`${megabytes(received)} / ${megabytes(size)}`}</span>
        </div>
      )}
      <div className="iex-ask">
        {(step === 'idle' || step === 'checking' || step === 'current') && (
          <button type="button" className="pill" disabled={busy} onClick={check}>
            {t(step === 'checking' ? 'updChecking' : 'updCheck')}
          </button>
        )}
        {step === 'found' && status.installable && (
          <button type="button" className="pill" onClick={() => run(window.api.updates.download)}>
            {t('updDownload').replace('{size}', megabytes(size))}
          </button>
        )}
        {step === 'downloading' && (
          <button type="button" className="pill" onClick={() => void window.api.updates.cancel()}>
            {t('updCancel')}
          </button>
        )}
        {step === 'ready' && (
          <button type="button" className="pill" onClick={() => run(window.api.updates.install)}>
            {t('updInstall')}
          </button>
        )}
        <a href={status.page ?? `${SOURCE_URL}/releases`} target="_blank" rel="noreferrer">
          {t(version ? 'updNotes' : 'setUpdatesBtn')}
        </a>
      </div>
      <label className="al-check">
        <input
          type="checkbox"
          checked={status.auto}
          onChange={(e) => {
            const on = e.target.checked
            run(() => window.api.updates.setAuto(on))
          }}
        />{' '}
        {t('updAuto')}
      </label>
      {step === 'ready' && <div className="wl-hint small">{t('updReady')}</div>}
      {status.error && <div className="srv-warn">⚠ {status.error}</div>}
    </div>
  )
}

export default UpdatesSection
