import { useCallback, useEffect, useRef, useState } from 'react'
import { onPriceAlertRequest, takePriceAlert } from '../lib/alertDraft'
import { inputValues } from '../lib/autoDrawRun'
import { formatClock, formatDateTime, parseNumber, usdShort } from '../lib/format'
import { useVisibleInterval } from '../lib/visibility'
import { onPrefShared, setPrefShared } from '../lib/prefsBus'
import RefreshSelect, { rateText } from '../components/RefreshSelect'
import InfoDot from '../components/InfoDot'
import { REFRESH_WATCHLIST, type RefreshRate } from '../../../shared/refresh'
import { t, type TextKey } from '../i18n'
import ConfirmButton from '../components/ConfirmButton'
import { RefreshIcon } from '../components/Icons'
import { runAction } from '../lib/actions'
import { useAlertVolume } from '../lib/alertSound'
import { useAlertDevice } from '../lib/alertDevice'
import AlertDeviceToggles from '../components/AlertDeviceToggles'
import { timeframeLabel } from '../lib/timeframes'
import {
  ALERT_METRIC_NAME,
  ALERT_METRICS,
  alertTimeframes,
  hasTimeframes,
  MAX_ALERTS,
  MAX_ALERT_TIMEFRAMES,
  pineTimeframeOf,
  sanitizeAlertLog,
  sanitizeAlerts,
  type AlertCondition,
  type AlertDef,
  type AlertDirection,
  type AlertLogEntry,
  type AlertMetric,
  type AlertRuntime,
  type AlertScript,
  scansWatchlist
} from '../../../shared/alerts'
import { isSection, type WatchlistsState } from '../../../shared/watchlists'
import type { Timeframe } from '../../../shared/types'
import type { PanelProps } from './registry'
import { isChartNative, type ChartNative } from '../../../shared/autodraw/chartPatternSetup'
import { newId } from '../../../shared/newId'
import { smallPrice } from '../../../shared/smallPrice'

// The app's drawings that give alert signals: Auto Harmonics and the chart patterns
const signalNative = (n: unknown): n is 'autoHarmonics' | ChartNative =>
  n === 'autoHarmonics' || isChartNative(n)

const INDICATOR_TIMEFRAMES: Timeframe[] = ['1m', '5m', '15m', '30m', '1h', '4h', '1d', '1w']
const DIR_LABEL: Record<AlertDirection, TextKey> = {
  cross: 'alDirCross',
  up: 'alDirUp',
  down: 'alDirDown',
  above: 'alDirAbove',
  below: 'alDirBelow'
}

type Kind = Exclude<AlertCondition['kind'], 'drawing'> // drawing alerts are made from the chart
// In the list of figures: the column names of the watchlist, whose "%" is part of the name
const METRIC_LABEL: Record<AlertMetric, TextKey> = {
  changePct: 'wlColChange',
  pct1h: 'wlCol1h',
  pct7d: 'wlCol7d',
  pct30d: 'wlCol30d',
  extPct: 'wlColExt',
  marketCap: 'wlColMarketCap'
}

// The watchlists an alert can scan (the automatic marker lists too), with their ticker count
interface ListChoice {
  id: string
  name: string
  count: number
}
const listChoices = (raw: unknown): ListChoice[] => {
  const lists = (raw as Partial<WatchlistsState> | undefined)?.lists
  return Array.isArray(lists)
    ? lists
        .filter((l) => typeof l?.id === 'string' && Array.isArray(l.items))
        .map((l) => ({
          id: l.id,
          name: String(l.name ?? ''),
          count: l.items.filter((e) => !isSection(e)).length
        }))
    : []
}

// A number; K, M, B and T are understood after it (1.5T = 1 500 000 000 000), for market capitalisations
const UNIT: Record<string, number> = { k: 1e3, m: 1e6, b: 1e9, t: 1e12 }
const parseLevel = (s: string): number | null => {
  const m = /^(.*?)\s*([kmbt])?\s*$/i.exec(s)
  const v = m && parseNumber(m[1])
  return v === null ? null : v * (UNIT[(m?.[2] ?? '').toLowerCase()] ?? 1)
}

// As the message of the alert writes it: a tiny price is 0.0₅4, not 4e-7
const levelLabel = (v: number): string => smallPrice(v) ?? String(v)

function describe(a: AlertDef): string {
  const c = a.condition
  const tfs = alertTimeframes(a).map(timeframeLabel).join(', ')
  const dir = (d: AlertDirection): string => t(DIR_LABEL[d])
  const tag = a.live !== undefined ? ` · ${t('alLiveTag').replace('{s}', rateText(a.live))}` : ''
  if (c.kind === 'price')
    return `${t('alPrice')} ${dir(c.dir)} ${levelLabel(c.level)}${a.live === undefined ? ` · ${t('alAutoPrice')}` : ''}${tag}`
  if (c.kind === 'metric')
    return `${ALERT_METRIC_NAME[c.metric]} ${dir(c.dir)} ${c.metric === 'marketCap' ? usdShort(c.level) : `${c.level}%`}${tag}`
  if (c.kind === 'drawing') return `${t('alKindDrawing')} ${c.label} (${dir(c.dir)})`
  if (c.kind === 'event') return `${t('alEarningsLine').replace('{n}', String(c.days))}`
  if (c.kind === 'plot')
    return `${c.script.name} · ${c.plot} ${dir(c.dir)} ${c.plot2 ?? levelLabel(c.level)} (${tfs})${tag}`
  return `${c.script.name} · ${t('alKindSignal')} (${tfs})${tag}`
}

// An alert that is changed or turned on again waits anew: its last firing no longer counts
const sameWatch = (a: AlertDef, b: AlertDef): boolean =>
  a.once === b.once &&
  a.watchlistId === b.watchlistId &&
  JSON.stringify([a.condition, alertTimeframes(a)]) ===
    JSON.stringify([b.condition, alertTimeframes(b)])

const ORIGIN = {} // this panel, on the shared preferences bus

const when = (ms: number): string => formatDateTime(ms)

function AlertsPanel({
  providerId,
  symbol,
  timeframe,
  profileId,
  indicators,
  openSymbol
}: PanelProps): React.JSX.Element {
  const [alerts, setAlerts] = useState<AlertDef[]>([])
  const [log, setLog] = useState<AlertLogEntry[]>([])
  const [runtime, setRuntime] = useState<Record<string, AlertRuntime>>({})
  const [loaded, setLoaded] = useState(false)
  const [form, setForm] = useState<{ editing: string | null } | null>(null)

  // form fields
  const [kind, setKind] = useState<Kind>('price')
  const [dir, setDir] = useState<AlertDirection>('cross')
  const [metric, setMetric] = useState<AlertMetric>('pct7d')
  const [levelText, setLevelText] = useState('')
  const [name, setName] = useState('')
  const [once, setOnce] = useState(false)
  const [sound, setSound] = useState(true)
  const [webhook, setWebhook] = useState(false)
  const [webhookUrl, setWebhookUrl] = useState('') // '' = none set (or a browser, which cannot see it)
  const [volume] = useAlertVolume()
  const [device] = useAlertDevice()
  const [alTfs, setAlTfs] = useState<Timeframe[]>([timeframe]) // timeframes of an indicator alert (a price alert has none)
  const alTf = alTfs[0]
  const [listId, setListId] = useState('') // '' = the symbol of the chart; otherwise a watchlist scanned whole
  const [lists, setLists] = useState<ListChoice[]>([])
  const [liveRate, setLiveRate] = useState<RefreshRate | null>(null) // null = auto
  const [scriptUid, setScriptUid] = useState('')
  const [plots, setPlots] = useState<string[]>([])
  const [plot, setPlot] = useState('')
  const [plot2, setPlot2] = useState('') // '' = against a level; otherwise another line of the indicator
  const [plotsState, setPlotsState] = useState<'idle' | 'loading' | string>('idle')
  const [kept, setKept] = useState<AlertScript | null>(null) // script of the alert being edited
  const [formError, setFormError] = useState<string | null>(null)

  const onChart = (indicators?.active ?? [])
    .map((a) => ({ a, def: indicators?.byId.get(a.scriptId) }))
    .filter(
      (x): x is { a: (typeof x)['a']; def: NonNullable<typeof x.def> } =>
        !!x.def && (!x.def.native || signalNative(x.def.native))
    )
  // the harmonics drawing gives signals, no lines
  const pickable = onChart.filter((x) => kind === 'pine' || !x.def.native)
  const chosenKind =
    onChart.find((x) => x.a.uid === scriptUid)?.def.native ?? (scriptUid ? undefined : kept?.native)
  const chosenNative = signalNative(chosenKind)

  const reload = useCallback(async (): Promise<void> => {
    const res = await window.api.prefs.get()
    if (!res.ok) return
    setAlerts(sanitizeAlerts(res.prefs.alerts))
    setLog(sanitizeAlertLog(res.prefs.alertLog))
    setLists(listChoices(res.prefs.watchlists))
    setRuntime(await window.api.alerts.runtime())
  }, [])

  useEffect(() => {
    setLoaded(false)
    void reload().then(() => setLoaded(true))
  }, [profileId, reload])

  // A new alert fired, the state of the checks moves on
  useEffect(() => {
    const off = window.api.alerts.onFired(() => void reload())
    // changed by the bell of a drawing, in a browser or by the main process (docs/sync.md)
    const offPrefs = onPrefShared((key, _value, origin) => {
      if (origin !== ORIGIN && ['alerts', 'alertLog', 'watchlists'].includes(key)) void reload()
    })
    return () => {
      offPrefs()
      off()
    }
  }, [reload])
  useVisibleInterval(
    useCallback(() => void window.api.alerts.runtime().then(setRuntime), []),
    10_000
  )

  const save = (next: AlertDef[]): void => {
    setAlerts(next)
    setPrefShared('alerts', next, ORIGIN) // the shared bus: the lines on the charts follow at once
  }

  // The lines of the chosen indicator (the script is run once to know them)
  useEffect(() => {
    // (kept: the script of the alert being edited)
    const chosen = onChart.find((x) => x.a.uid === scriptUid)
    const script = chosen
      ? { code: chosen.def.code, inputs: chosen.a.inputs }
      : scriptUid
        ? null
        : kept
    if (!form || kind !== 'plot' || (!scriptUid && !kept)) {
      setPlots([])
      return
    }
    if (!script) return
    let cancelled = false
    setPlotsState('loading')
    void (async () => {
      const candles = await window.api.getCandles({ providerId, symbol, timeframe: alTf })
      if (cancelled) return
      if (!candles.ok) return setPlotsState(candles.error)
      const res = await window.api.runIndicator({
        code: script.code,
        inputs: script.inputs,
        candles: candles.candles.slice(-600),
        timeframe: pineTimeframeOf(alTf)
      })
      if (cancelled) return
      if (!res.ok) return setPlotsState(res.error)
      const titles = res.plots.filter((p) => p.style !== 'level').map((p) => p.title)
      setPlots(titles)
      setPlot((cur) => (titles.includes(cur) || (!chosen && cur) ? cur : (titles[0] ?? '')))
      setPlotsState(titles.length === 0 ? t('alNoPlots') : 'idle')
    })()
    return () => {
      cancelled = true
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [form, kind, scriptUid, kept, providerId, symbol, alTf])

  const openForm = (a?: AlertDef): void => {
    setFormError(null)
    setWebhook(a?.webhook === true)
    if (!window.api.remote) void window.api.webhook.state().then((s) => setWebhookUrl(s.url))
    setPlotsState('idle')
    if (a?.condition.kind === 'drawing') return
    if (a) {
      setForm({ editing: a.id })
      setKind(a.condition.kind)
      setName(a.name)
      setOnce(a.once)
      setSound(a.sound)
      setAlTfs(alertTimeframes(a))
      setListId(a.watchlistId ?? '')
      setLiveRate(a.live ?? null)
      setMetric(a.condition.kind === 'metric' ? a.condition.metric : 'pct7d')
      setDir(
        a.condition.kind === 'pine' || a.condition.kind === 'event' ? 'cross' : a.condition.dir
      )
      setLevelText(
        a.condition.kind === 'pine'
          ? ''
          : a.condition.kind === 'event'
            ? String(a.condition.days)
            : String(a.condition.level)
      )
      setKept(
        a.condition.kind === 'pine' || a.condition.kind === 'plot' ? a.condition.script : null
      )
      setPlot(a.condition.kind === 'plot' ? a.condition.plot : '')
      setPlot2(a.condition.kind === 'plot' ? (a.condition.plot2 ?? '') : '')
      setScriptUid('')
    } else {
      setForm({ editing: null })
      setKind('price')
      setName('')
      setOnce(false)
      setSound(true)
      setAlTfs([timeframe])
      setListId('')
      setLiveRate(null)
      setDir('cross')
      setLevelText('')
      setKept(null)
      setPlot('')
      setPlot2('')
      setScriptUid('')
    }
  }

  // A level sent by the chart's right-click menu: new price alert, form open with that level
  const openFormRef = useRef(openForm)
  useEffect(() => {
    openFormRef.current = openForm
  })
  useEffect(() => {
    const take = (): void => {
      const level = takePriceAlert()
      if (level === null) return
      openFormRef.current()
      setLevelText(String(level))
    }
    take()
    return onPriceAlertRequest(take)
  }, [])

  const editingAlert = form?.editing ? alerts.find((a) => a.id === form.editing) : undefined
  const fillLastPrice = async (): Promise<void> => {
    // an alert keeps its own symbol, whatever the chart shows
    const own = editingAlert && !editingAlert.watchlistId ? editingAlert : { providerId, symbol }
    const res = await window.api.getQuotes({
      items: [{ providerId: own.providerId, symbol: own.symbol }]
    })
    if (res.ok && res.quotes[0]?.ok) setLevelText(String(res.quotes[0].last))
  }

  const submit = (): void => {
    const editing = editingAlert
    const level = parseLevel(levelText)
    let script: AlertScript | null = kept
    if (kind === 'plot' || kind === 'pine') {
      const chosen = onChart.find((x) => x.a.uid === scriptUid)
      if (chosen)
        script =
          chosen.def.native && signalNative(chosen.def.native)
            ? {
                name: chosen.def.name,
                code: chosen.def.code,
                inputs: inputValues(chosen.def.code, chosen.a.inputs),
                native: chosen.def.native
              }
            : { name: chosen.def.name, code: chosen.def.code, inputs: chosen.a.inputs }
      if (kind === 'plot' && script?.native) return setFormError(t('alPickIndicator'))
      if (!script) return setFormError(t('alPickIndicator'))
    }
    const lineVsLine = kind === 'plot' && plot2 !== ''
    if (kind !== 'pine' && !lineVsLine && level === null) return setFormError(t('alNeedLevel'))
    if (lineVsLine && plot2 === plot) return setFormError(t('alSameLine'))
    if (kind === 'event' && (level === null || level < 0 || level > 60))
      return setFormError(t('alNeedDays'))
    if (kind === 'plot' && !plot) return setFormError(t('alPickPlot'))
    if (!editing && alerts.length >= MAX_ALERTS) return setFormError(t('alLimit'))
    let condition: AlertCondition
    if (kind === 'price') condition = { kind, level: level as number, dir }
    else if (kind === 'metric') condition = { kind, metric, level: level as number, dir }
    else if (kind === 'event')
      condition = { kind, event: 'earnings', days: Math.round(level as number) }
    else if (kind === 'plot')
      condition = {
        kind,
        script: script as AlertScript,
        plot,
        level: lineVsLine ? 0 : (level as number),
        dir,
        ...(lineVsLine ? { plot2 } : {})
      }
    else condition = { kind, script: script as AlertScript }
    const scanList = listId !== '' && scansWatchlist(condition) ? listId : undefined
    if (scanList && !lists.some((l) => l.id === scanList)) return setFormError(t('alListGone'))
    // an alert that watches one symbol keeps it, whatever the chart shows; one that scanned a list takes the chart's
    const own = editing && !editing.watchlistId ? editing : { providerId, symbol }
    const def: AlertDef = {
      id: editing?.id ?? newId(),
      name: name.trim() || editing?.name || own.symbol,
      providerId: own.providerId,
      symbol: own.symbol,
      timeframe:
        kind === 'price' || kind === 'metric' || kind === 'event'
          ? kind === 'price'
            ? '1m'
            : '1d'
          : alTf,
      ...(hasTimeframes(condition) && alTfs.length > 1 ? { timeframes: alTfs } : {}),
      ...(scanList ? { watchlistId: scanList } : {}),
      ...(liveRate !== null && kind !== 'event' ? { live: liveRate } : {}),
      condition,
      enabled: editing?.enabled ?? true,
      once,
      sound,
      ...(webhook ? { webhook } : {}),
      createdAt: editing?.createdAt ?? Date.now()
    }
    if (editing && sameWatch(editing, def)) def.lastFiredAt = editing.lastFiredAt
    save(editing ? alerts.map((a) => (a.id === editing.id ? def : a)) : [def, ...alerts])
    setForm(null)
  }

  const clearLog = (): void => {
    setLog([])
    setPrefShared('alertLog', undefined, ORIGIN)
  }

  const listName = (id: string): string => lists.find((l) => l.id === id)?.name ?? t('alListGone')

  return (
    <div className="al">
      <div className="wl-toolbar">
        <button className="pill on" onClick={() => openForm()} disabled={form !== null}>
          + {t('alNew')}
        </button>
        {!window.api.remote && (
          <button
            className="pill"
            title={t('alTestTip')}
            onClick={() => void window.api.alerts.test()}
          >
            {t('alTest')}
          </button>
        )}
        <button
          className="pill"
          title={t('alSoundOpen')}
          onClick={() => runAction('settings:alerts')}
        >
          {volume === 0 || !device.sound ? '🔇' : '🔊'} {volume}%
        </button>
      </div>
      {window.api.remote && <AlertDeviceToggles />}

      {form && (
        <div className="al-form">
          <div className="al-target">
            {kind !== 'price' && listId !== ''
              ? `☰ ${listName(listId)}`
              : editingAlert && !editingAlert.watchlistId
                ? editingAlert.symbol
                : symbol}
            {kind === 'price' && liveRate === null && ` · ${t('alAutoPrice')}`}
          </div>
          <label className="al-field">
            <span>{t('alType')}</span>
            {/* "Market cap" is one of the metrics; it is also offered here, where it is looked for first */}
            <select
              className="tf-select"
              value={kind === 'metric' && metric === 'marketCap' ? 'cap' : kind}
              onChange={(e) => {
                const v = e.target.value
                if (v === 'cap') {
                  setKind('metric')
                  setMetric('marketCap')
                  return
                }
                if (v === 'metric' && metric === 'marketCap') setMetric('changePct')
                setKind(v as Kind)
              }}
            >
              <option value="price">{t('alKindPrice')}</option>
              <option value="cap">{t('alKindCap')}</option>
              <option value="metric">{t('alKindMetric')}</option>
              <option value="event">{t('alKindEarnings')}</option>
              <option value="plot">{t('alKindPlot')}</option>
              <option value="pine">{t('alKindSignal')}</option>
            </select>
          </label>
          {kind === 'metric' && (
            <label className="al-field">
              <span>{t('alMetric')}</span>
              <select
                className="tf-select"
                value={metric}
                onChange={(e) => setMetric(e.target.value as AlertMetric)}
              >
                {ALERT_METRICS.map((k) => (
                  <option key={k} value={k}>
                    {t(METRIC_LABEL[k])}
                    {k === 'marketCap' && ' ($)'}
                  </option>
                ))}
              </select>
              <InfoDot text={t('alMetricTip')} />
            </label>
          )}
          {(kind === 'plot' || kind === 'pine') && (
            <label className="al-field">
              <span>{t('alIndicator')}</span>
              <select
                className="tf-select"
                value={scriptUid}
                onChange={(e) => setScriptUid(e.target.value)}
              >
                <option value="">{kept ? `${kept.name} (${t('alKeep')})` : t('alChoose')}</option>
                {pickable.map((x) => (
                  <option key={x.a.uid} value={x.a.uid}>
                    {x.def.name}
                  </option>
                ))}
              </select>
            </label>
          )}
          {kind === 'plot' && (
            <label className="al-field">
              <span>{t('alPlot')}</span>
              <select className="tf-select" value={plot} onChange={(e) => setPlot(e.target.value)}>
                {plot && !plots.includes(plot) && <option value={plot}>{plot}</option>}
                {plots.map((p) => (
                  <option key={p} value={p}>
                    {p}
                  </option>
                ))}
              </select>
            </label>
          )}
          {kind === 'plot' && (
            <label className="al-field">
              <span>{t('alAgainst')}</span>
              <select
                className="tf-select"
                value={plot2}
                onChange={(e) => setPlot2(e.target.value)}
              >
                <option value="">{t('alAgainstLevel')}</option>
                {plot2 && !plots.includes(plot2) && <option value={plot2}>{plot2}</option>}
                {plots
                  .filter((p) => p !== plot)
                  .map((p) => (
                    <option key={p} value={p}>
                      {t('alAgainstLine').replace('{p}', p)}
                    </option>
                  ))}
              </select>
            </label>
          )}
          {kind !== 'price' && (
            <label className="al-field">
              <span>{t('alSymbols')}</span>
              <select
                className="tf-select"
                value={listId}
                onChange={(e) => setListId(e.target.value)}
              >
                <option value="">
                  {t('alThisChart').replace(
                    '{s}',
                    editingAlert && !editingAlert.watchlistId ? editingAlert.symbol : symbol
                  )}
                </option>
                {listId !== '' && !lists.some((l) => l.id === listId) && (
                  <option value={listId}>{t('alListGone')}</option>
                )}
                {lists.map((l) => (
                  <option key={l.id} value={l.id}>
                    {t('alListOption').replace('{name}', l.name).replace('{n}', String(l.count))}
                  </option>
                ))}
              </select>
              <InfoDot text={t('alSymbolsTip')} />
            </label>
          )}
          {(kind === 'plot' || kind === 'pine') && (
            <div className="al-field">
              <span>{t('alTimeframes')}</span>
              <div className="al-tfs">
                {[
                  ...alTfs.filter((x) => !INDICATOR_TIMEFRAMES.includes(x)), // a custom timeframe
                  ...INDICATOR_TIMEFRAMES
                ].map((tf) => {
                  const on = alTfs.includes(tf)
                  return (
                    <button
                      key={tf}
                      className={'pill' + (on ? ' on' : '')}
                      title={t('alTimeframesTip')}
                      onClick={() =>
                        setAlTfs((cur) =>
                          on
                            ? cur.length > 1
                              ? cur.filter((x) => x !== tf)
                              : cur
                            : cur.length < MAX_ALERT_TIMEFRAMES
                              ? [...cur, tf]
                              : cur
                        )
                      }
                    >
                      {timeframeLabel(tf)}
                    </button>
                  )
                })}
              </div>
            </div>
          )}
          {kind === 'plot' && plotsState !== 'idle' && (
            <div className="wl-hint small">
              {plotsState === 'loading' ? t('loading') : plotsState}
            </div>
          )}
          {kind === 'pine' && (
            <div className="wl-hint small">
              {t(
                !chosenNative
                  ? 'alSignalHint'
                  : chosenKind === 'autoHarmonics'
                    ? 'alSignalHarmonics'
                    : 'alSignalChart'
              )}
            </div>
          )}
          {kind === 'event' && (
            <>
              <label className="al-field">
                <span>{t('alDaysBefore')}</span>
                <input
                  className="wl-input"
                  value={levelText}
                  onChange={(e) => setLevelText(e.target.value)}
                  inputMode="numeric"
                />
              </label>
              <div className="wl-hint small">{t('alEarningsHint')}</div>
            </>
          )}
          {kind !== 'pine' && kind !== 'event' && (
            <>
              <label className="al-field">
                <span>{t('alCondition')}</span>
                <select
                  className="tf-select"
                  value={dir}
                  title={t('alStateTip')}
                  onChange={(e) => setDir(e.target.value as AlertDirection)}
                >
                  <option value="cross">{t('alDirCross')}</option>
                  <option value="up">
                    {t(kind === 'plot' && plot2 ? 'alDirOver' : 'alDirUp')}
                  </option>
                  <option value="down">
                    {t(kind === 'plot' && plot2 ? 'alDirUnder' : 'alDirDown')}
                  </option>
                  <option value="above">{t('alDirAbove')}</option>
                  <option value="below">{t('alDirBelow')}</option>
                </select>
              </label>
              {!(kind === 'plot' && plot2) && (
                <label className="al-field">
                  <span>{t('alLevel')}</span>
                  <input
                    className="wl-input"
                    value={levelText}
                    onChange={(e) => setLevelText(e.target.value)}
                    inputMode="decimal"
                  />
                  {kind === 'price' && (
                    <button
                      className="pill"
                      title={t('alLastPrice')}
                      onClick={() => void fillLastPrice()}
                    >
                      <RefreshIcon />
                    </button>
                  )}
                </label>
              )}
            </>
          )}
          <label className="al-field">
            <span>{t('alLive')}</span>
            <RefreshSelect
              value={liveRate}
              options={REFRESH_WATCHLIST}
              onChange={setLiveRate}
              autoLabel={kind === 'price' || kind === 'metric' ? t('alAutoPrice') : t('alAutoBar')}
            />
            <InfoDot
              text={[
                kind === 'price' || kind === 'metric' ? t('alHintPriceAuto') : t('alHintIndAuto'),
                t('alHintLive'),
                t('rfTip')
              ]}
            />
          </label>
          <label className="al-field">
            <span>{t('alName')}</span>
            <input
              className="wl-input"
              value={name}
              maxLength={80}
              placeholder={symbol}
              onChange={(e) => setName(e.target.value)}
            />
          </label>
          <label className="al-check">
            <input type="checkbox" checked={once} onChange={(e) => setOnce(e.target.checked)} />{' '}
            {t('alOnce')}
          </label>
          <label className="al-check">
            <input type="checkbox" checked={sound} onChange={(e) => setSound(e.target.checked)} />{' '}
            {t('alSound')}
          </label>
          {!window.api.remote && (
            <label className="al-check" title={t('alWebhookTip')}>
              <input
                type="checkbox"
                checked={webhook}
                disabled={!webhookUrl && !webhook}
                onChange={(e) => setWebhook(e.target.checked)}
              />{' '}
              {t('alWebhook')}
              {!webhookUrl && (
                <button className="pill" onClick={() => runAction('settings:webhook')}>
                  {t('alWebhookNone')}
                </button>
              )}
            </label>
          )}
          {formError && <div className="wl-error">{formError}</div>}
          <div className="wl-toolbar">
            <button className="pill on" onClick={submit}>
              {t('alSave')}
            </button>
            <button className="pill" onClick={() => setForm(null)}>
              {t('wlCancel')}
            </button>
          </div>
        </div>
      )}

      <div className="al-title">{t('alActive')}</div>
      {loaded && alerts.length === 0 && <div className="wl-hint">{t('alEmpty')}</div>}
      {alerts.map((a) => {
        const rt = runtime[a.id]
        return (
          <div key={a.id} className={'al-item' + (a.enabled ? '' : ' off')}>
            <input
              type="checkbox"
              title={t('alEnabled')}
              checked={a.enabled}
              onChange={(e) =>
                save(
                  alerts.map((x) =>
                    x.id === a.id
                      ? {
                          ...x,
                          enabled: e.target.checked,
                          lastFiredAt: e.target.checked ? undefined : x.lastFiredAt
                        }
                      : x
                  )
                )
              }
            />
            <div className="al-main" onClick={() => openSymbol(a.providerId, a.symbol)}>
              <div className="al-name">
                {a.name}{' '}
                <span className="al-sym">
                  {a.watchlistId ? `☰ ${listName(a.watchlistId)}` : a.symbol}
                </span>
              </div>
              <div className="al-desc">
                {describe(a)}
                {a.webhook && ` · ${t('alWebhookTag')}`}
              </div>
              {a.enabled && (rt?.targets ?? 0) > 1 && (
                <div className="al-desc dim">
                  {t('alTargets')
                    .replace('{n}', String(rt?.targets))
                    .replace('{f}', String(rt?.failing ?? 0))}
                </div>
              )}
              {a.enabled && rt?.error && <div className="al-err">{rt.error}</div>}
              {a.enabled && !rt?.error && rt?.checkedAt && (
                <div className="al-desc dim">
                  {t('alChecked')} {formatClock(rt.checkedAt)}
                </div>
              )}
            </div>
            <button
              className="icon-btn"
              title={a.condition.kind === 'drawing' ? t('alDrawingManaged') : t('alEdit')}
              disabled={a.condition.kind === 'drawing'}
              onClick={() => openForm(a)}
            >
              ✎
            </button>
            <button
              className="icon-btn"
              title={t('wlRemove')}
              onClick={() => save(alerts.filter((x) => x.id !== a.id))}
            >
              ×
            </button>
          </div>
        )
      })}

      <div className="al-title">
        {t('alJournal')}
        {log.length > 0 && (
          <ConfirmButton
            className="pill"
            label={t('alClear')}
            armedLabel={t('confirmYes')}
            armedTitle={t('confirmDeleteTip')}
            onConfirm={clearLog}
          />
        )}
      </div>
      {loaded && log.length === 0 && <div className="wl-hint">{t('alJournalEmpty')}</div>}
      {log.map((e) => (
        <div
          key={e.id}
          className="al-log"
          onClick={() => e.symbol && openSymbol(e.providerId, e.symbol)}
        >
          <div className="al-desc dim">{when(e.time)}</div>
          <div className="al-name">
            {e.name} <span className="al-sym">{e.symbol}</span>
          </div>
          <div className="al-desc">{e.message}</div>
        </div>
      ))}
    </div>
  )
}

export default AlertsPanel
