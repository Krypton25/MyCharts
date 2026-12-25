import { useCallback, useEffect, useState } from 'react'
import { formatDay } from '../lib/format'
import { t, type TextKey } from '../i18n'
import SettingHeader from './SettingHeader'
import { blockId } from '../lib/settingsBlocks'
import SymbolIndexSection from './SymbolIndexSection'
import RefreshSelect from './RefreshSelect'
import { usePref } from '../lib/usePref'
import {
  BACKGROUND_PREFETCH,
  BACKGROUND_RATES,
  PREBUILD_MODE,
  PREBUILD_PARTS,
  PREBUILD_PART_IDS,
  partOn,
  type PrebuildMode,
  type PrebuildPart,
  type PrebuildParts
} from './PrebuildBanner'
import { isRefreshRate, type RefreshRate } from '../../../shared/refresh'
import KeptSeriesDialog from './KeptSeriesDialog'
import TickerReset from './TickerReset'
import { CACHE_AGES_DAYS, CACHE_SIZES_MB, type StorageStats } from '../../../shared/storage'

const PART_LABEL: Record<PrebuildPart, TextKey> = {
  quotes: 'prebuildPartQuotes',
  overview: 'prebuildPartOverview',
  calendar: 'prebuildPartCalendar',
  onchain: 'prebuildPartOnchain',
  macro: 'prebuildPartMacro'
}

const mb = (bytes: number): string =>
  bytes >= 1073741824
    ? `${(bytes / 1073741824).toFixed(2)} GB`
    : `${(bytes / 1048576).toFixed(1)} MB`

// "Storage" panel of the Settings: size of the market data cache, its limits, cleanup and reset
function StorageSection(): React.JSX.Element {
  const [stats, setStats] = useState<StorageStats | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [maxMB, setMaxMB] = useState(2048)
  const [maxDays, setMaxDays] = useState(180)
  const [busy, setBusy] = useState(false)
  const [note, setNote] = useState<string | null>(null)
  const [confirmReset, setConfirmReset] = useState(false)
  const [keptOpen, setKeptOpen] = useState(false)
  const [protect, setProtect] = useState(true)
  const [capsNote, setCapsNote] = useState<string | null>(null)

  const refresh = useCallback(async (): Promise<void> => {
    const res = await window.api.cache.stats()
    if (res.ok) {
      setStats(res)
      setError(null)
    } else setError(res.error)
  }, [])

  useEffect(() => {
    void refresh()
    void window.api.app.getSettings().then((s) => {
      setMaxMB(s.cacheMaxMB)
      setMaxDays(s.cacheMaxAgeDays)
      setProtect(s.protectUnrecoverable)
    })
  }, [refresh])

  const run = async (action: () => Promise<void>): Promise<void> => {
    setBusy(true)
    setNote(null)
    try {
      await action()
    } finally {
      setBusy(false)
      await refresh()
    }
  }

  const options = (
    values: number[],
    zeroLabel: string,
    unit?: (v: number) => string
  ): React.JSX.Element[] =>
    values.map((v) => (
      <option key={v} value={v}>
        {v === 0 ? zeroLabel : unit ? unit(v) : v}
      </option>
    ))

  const [bgRaw, setBg] = usePref<RefreshRate | 'off'>(BACKGROUND_PREFETCH, 'openclose')
  const bg: RefreshRate | 'off' = bgRaw === 'off' || isRefreshRate(bgRaw) ? bgRaw : 'openclose'

  const [modeRaw, setMode] = usePref<PrebuildMode>(PREBUILD_MODE, 'ask')
  const mode: PrebuildMode = modeRaw === 'always' || modeRaw === 'never' ? modeRaw : 'ask'
  const [parts, setParts] = usePref<PrebuildParts>(PREBUILD_PARTS, {})

  return (
    <>
      <div className="setting" id={blockId('database')}>
        <SettingHeader title={t('prebuildModeTitle')} info={t('prebuildModeInfo')} />
        <select
          className="tf-select"
          value={mode}
          onChange={(e) => setMode(e.target.value as PrebuildMode)}
          title={t('prebuildModeInfo')}
        >
          <option value="ask">{t('prebuildModeAsk')}</option>
          <option value="always">{t('prebuildModeAlways')}</option>
          <option value="never">{t('prebuildModeNever')}</option>
        </select>
      </div>
      <div className="setting">
        <SettingHeader title={t('prebuildPartsTitle')} info={t('prebuildPartsInfo')} />
        {PREBUILD_PART_IDS.map((id) => (
          <label key={id} className="al-check">
            <input
              type="checkbox"
              checked={partOn(parts, id)}
              onChange={(e) => setParts({ ...parts, [id]: e.target.checked })}
            />{' '}
            {t(PART_LABEL[id])}
          </label>
        ))}
      </div>
      <div className="setting">
        <SettingHeader title={t('bgPrefetchTitle')} info={t('bgPrefetchInfo')} />
        <RefreshSelect
          value={bg === 'off' ? null : bg}
          options={BACKGROUND_RATES}
          offLabel={t('bgPrefetchOff')}
          onChange={(r) => setBg(r ?? 'off')}
          title={t('bgPrefetchInfo')}
        />
      </div>
      {/* Bars the source no longer serves live only here: a copy, and the series that no cleanup may touch */}
      {!window.api.remote && (
        <>
          <SymbolIndexSection />
          <div className="setting">
            <SettingHeader
              title={t('stProtectTitle')}
              info={[t('stProtectInfo'), t('stBackupInfo')]}
            />
            <div className="wl-toolbar">
              <label className="st-check" title={t('stAutoProtectTip')}>
                <input
                  type="checkbox"
                  checked={protect}
                  onChange={(e) => {
                    setProtect(e.target.checked)
                    void window.api.app.setSettings({ protectUnrecoverable: e.target.checked })
                  }}
                />
                {t('stAutoProtect')}
              </label>
            </div>
            <div className="wl-toolbar">
              <button className="pill" disabled={busy} onClick={() => setKeptOpen(true)}>
                {t('stKeptOpen')}
              </button>
              <button
                className="pill"
                disabled={busy}
                onClick={() =>
                  void run(async () => {
                    const res = await window.api.cache.backup()
                    if (res.ok)
                      setNote(
                        t('stBackupDone')
                          .replace('{path}', res.path)
                          .replace('{size}', mb(res.bytes))
                      )
                    else if (!res.cancelled) setNote(res.error)
                  })
                }
              >
                {t('stBackup')}
              </button>
              <button
                className="pill"
                disabled={busy}
                onClick={() =>
                  void run(async () => {
                    const res = await window.api.cache.restore()
                    if (res.ok) setNote(t('stRestoreDone'))
                    else if (!res.cancelled) setNote(res.error)
                  })
                }
              >
                {t('stRestore')}
              </button>
            </div>
          </div>
        </>
      )}
      <div className="setting">
        <SettingHeader title={t('stTitle')} info={[t('stIntro'), t('stLimitHint')]} />
        {error && <div className="ds-warn">{`${t('stError')}: ${error}`}</div>}
        {stats && (
          <div className="st-grid">
            <span>{t('stSize')}</span>
            <b>{mb(stats.sizeBytes)}</b>
            <span>{t('stCandles')}</span>
            <b>{stats.candles.toLocaleString('en-US')}</b>
            <span>{t('stSeries')}</span>
            <b>{stats.series.toLocaleString('en-US')}</b>
            <span>{t('stSymbols')}</span>
            <b>{stats.symbols.toLocaleString('en-US')}</b>
            <span>{t('stOldest')}</span>
            <b>{stats.oldestUseSec ? formatDay(stats.oldestUseSec * 1000) : t('stNever')}</b>
          </div>
        )}
        {!window.api.remote && (
          <>
            <label className="al-field">
              <span className="st-label">{t('stMaxSize')}</span>
              <select
                className="tf-select"
                value={maxMB}
                onChange={(e) => {
                  const v = Number(e.target.value)
                  setMaxMB(v)
                  void window.api.app.setSettings({ cacheMaxMB: v })
                }}
              >
                {options(CACHE_SIZES_MB, t('stNoLimit'), (v) =>
                  v >= 1024 ? `${v / 1024} GB` : `${v} MB`
                )}
              </select>
            </label>
            <label className="al-field">
              <span className="st-label">{t('stMaxAge')}</span>
              <select
                className="tf-select"
                value={maxDays}
                onChange={(e) => {
                  const v = Number(e.target.value)
                  setMaxDays(v)
                  void window.api.app.setSettings({ cacheMaxAgeDays: v })
                }}
              >
                {options(CACHE_AGES_DAYS, t('stNeverPurge'), (v) => `${v} ${t('stDays')}`)}
              </select>
            </label>
            <div className="wl-toolbar">
              <button
                className="pill"
                disabled={busy}
                title={t('stCleanTip')}
                onClick={() =>
                  void run(async () => {
                    const res = await window.api.cache.cleanup()
                    setNote(
                      res.ok
                        ? t('stCleaned').replace('{n}', String(res.info.removedSeries))
                        : res.error
                    )
                  })
                }
              >
                {t('stClean')}
              </button>
              <button
                className="pill"
                disabled={busy}
                title={t('stRefreshTip')}
                onClick={() => void refresh()}
              >
                {t('stRefresh')}
              </button>
              {!confirmReset && (
                <button
                  className="pill danger"
                  disabled={busy}
                  title={t('stResetTip')}
                  onClick={() => setConfirmReset(true)}
                >
                  {t('stReset')}
                </button>
              )}
            </div>
            {confirmReset && (
              <div className="st-confirm">
                <div className="ds-warn">{t('stResetConfirm')}</div>
                <div className="wl-toolbar">
                  <button
                    className="pill danger"
                    disabled={busy}
                    onClick={() =>
                      void run(async () => {
                        const res = await window.api.cache.reset()
                        setConfirmReset(false)
                        setNote(res.ok ? t('stResetDone') : res.error)
                      })
                    }
                  >
                    {t('stResetYes')}
                  </button>
                  <button className="pill" onClick={() => setConfirmReset(false)}>
                    {t('wlCancel')}
                  </button>
                </div>
              </div>
            )}
          </>
        )}
        {note && <div className="ds-hint">{note}</div>}
      </div>
      {!window.api.remote && (
        <>
          <TickerReset onDone={() => void refresh()} />
          <div className="setting">
            <SettingHeader title={t('stCapsTitle')} info={t('stCapsInfo')} />
            <div className="wl-toolbar">
              <button
                className="pill"
                disabled={busy}
                onClick={() =>
                  void run(async () => {
                    await window.api.caps.recompute()
                    setCapsNote(t('stCapsDone'))
                  })
                }
              >
                {t('stCapsRecompute')}
              </button>
            </div>
            {capsNote && <div className="ds-hint">{capsNote}</div>}
          </div>
        </>
      )}
      {keptOpen && <KeptSeriesDialog onClose={() => setKeptOpen(false)} />}
    </>
  )
}

export default StorageSection
