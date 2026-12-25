import { useState } from 'react'
import { formatClock, formatDay } from '../lib/format'
import { t } from '../i18n'
import { useSymbolIndex } from '../lib/useSymbolIndex'
import SettingHeader from './SettingHeader'

const when = (ms: number): string => `${formatDay(ms)} ${formatClock(ms)}`

// Settings > Database: the local symbol index (on / off, size, date, rebuild, delete)
function SymbolIndexSection(): React.JSX.Element | null {
  const { status, build, remove, setOn } = useSymbolIndex()
  const [details, setDetails] = useState(false)
  if (!status) return null
  const { building, count } = status
  const on = status.mode === 'on'
  return (
    <div className="setting">
      <SettingHeader title={t('sixTitle')} info={[t('sixInfo'), t('sixCleanInfo')]} />
      <label className="st-check" title={t('sixUseTip')}>
        <input
          type="checkbox"
          checked={on}
          disabled={building !== null}
          onChange={(e) =>
            void (e.target.checked && count === 0 ? build() : setOn(e.target.checked))
          }
        />
        {t('sixUse')}
      </label>
      <div className="st-grid">
        <span>{t('sixCount')}</span>
        <b>{count.toLocaleString('en-US')}</b>
        <span>{t('sixSize')}</span>
        <b>{count > 0 ? `≈ ${(status.bytes / 1048576).toFixed(1)} MB` : '—'}</b>
        <span>{t('sixUpdated')}</span>
        <b>{status.at ? when(status.at) : t('sixNever')}</b>
      </div>
      <div className="wl-toolbar">
        <button
          className="pill"
          disabled={building !== null}
          title={t('sixRebuildTip')}
          onClick={() => void build()}
        >
          {t(count > 0 ? 'sixRebuild' : 'sixBuild')}
        </button>
        {count > 0 && (
          <button className="pill" onClick={() => setDetails((v) => !v)}>
            {details ? '▾' : '▸'} {t('sixDetails')}
          </button>
        )}
        {count > 0 && (
          <button
            className="pill danger"
            disabled={building !== null}
            title={t('sixDeleteTip')}
            onClick={() => void remove()}
          >
            {t('sixDelete')}
          </button>
        )}
      </div>
      {building && (
        <div className="ds-hint">
          {t('sixBuilding').replace('{s}', building.source || '…')} {building.done}/{building.total}
        </div>
      )}
      {details && (
        <div className="st-grid six-sources">
          {status.sources.map((s) => (
            <div key={s.id} className="six-source">
              <span>{s.name}</span>
              <b>{s.count.toLocaleString('en-US')}</b>
              <span title={s.error ?? undefined} className={s.error ? 'six-error' : undefined}>
                {s.error
                  ? t('sixError')
                  : s.at
                    ? when(s.at)
                    : t(s.publishes ? 'sixNever' : 'sixSeen')}
              </span>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}

export default SymbolIndexSection
