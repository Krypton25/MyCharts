import { useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react'
import InfoDot from '../components/InfoDot'
import { t, type TextKey } from '../i18n'
import Tabs from '../components/Tabs'
import { formatTime } from '../lib/format'
import { timeframeLabel } from '../lib/timeframes'
import { symbolLabel } from '../lib/symbolLabel'
import { usePref } from '../lib/usePref'
import { usePhone } from '../lib/usePhone'
import { PanelShownContext } from '../lib/visibility'
import { setPatternTrades, type ChartTrade } from '../lib/patternTrades'
import { inputValues } from '../lib/autoDrawRun'
import {
  backtestLogic,
  HARMONIC_TIMINGS,
  harmonicTiming,
  PATTERN_ENTRY
} from '../../../shared/autodraw/harmonicSetup'
import { isChartNative } from '../../../shared/autodraw/chartPatternSetup'
import { HARMONIC_TABLE } from '../../../shared/autodraw/harmonics'
import { CHART_PATTERNS, chartPatternLogic } from '../../../shared/autodraw/chartPatterns'
import { CANDLE_PATTERNS, candleLogic } from '../../../shared/autodraw/candleBacktest'
import { GAP_ROWS, gapLogic } from '../../../shared/autodraw/gapBacktest'
import { FIB_ROWS, fibLogic } from '../../../shared/autodraw/fibBacktest'
import { DIVERGENCE_ROWS, divergenceLogic } from '../../../shared/autodraw/divergenceBacktest'
import {
  DIV_LENGTH,
  DIV_OSCILLATORS,
  copiedSettings,
  EXIT_LOGIC,
  isChoice,
  isFlag,
  num as setting,
  settingsKey,
  TAB_SETTINGS,
  tabSettingsOf,
  type AnyField,
  type SettingField,
  type SettingGroup,
  type SettingPart,
  type TabValues,
  type TradeTab
} from '../../../shared/backtestSettings'
import {
  HB_BAR_CHOICES,
  HB_TIMEFRAMES,
  hbTimeframes,
  isHbTimeframe,
  PATTERN_ENGINES,
  sanitizeHbPrefs,
  sumResultRows,
  withoutPatterns,
  type HbPhase,
  type HbPrefs,
  type HbTfResult,
  type PatternEngine,
  type Pnl,
  type ResultRow
} from '../../../shared/patternsBacktest'
import type { InputValue, ScriptDef } from '../../../shared/indicators'
import type { Timeframe } from '../../../shared/types'
import type { PanelProps } from './registry'
import SeasonalityTab from './SeasonalityTab'
import { errorText } from '../../../shared/values'

// Side pane "Patterns backtest": how pattern trades went on the chart's symbol over many timeframes at once. Tabs:
// Harmonics (the Results table of MC Auto Harmonics), then Chart patterns, Candles, Gaps, Fibonacci and Divergences.
// The settings are typed in the panel (shared/backtestSettings.ts) and are its own: those of the drawing on the chart
// are only copied on demand. Loading and computing happen in the main
// process (main/strategy/patternsBacktest.ts); each timeframe shows up as soon as it is done. The last tab, Seasonality, has its
// own page (SeasonalityTab.tsx).

interface RunState {
  engine: PatternEngine
  providerId: string
  symbol: string
  timeframes: Timeframe[]
  phases: Partial<Record<Timeframe, HbPhase>>
  started: number // ms, for the elapsed time shown while it runs
  results: Partial<Record<Timeframe, HbTfResult>>
  stopped: boolean
  error: string | null
  settings: TabValues // the settings it ran with
  settingsKey: string // what its figures depend on: another key = they are out of date
}
type Runs = Partial<Record<PatternEngine, RunState>>
// The last run of each tab, kept while the panel is closed (the figures take a while to compute)
let keptRuns: Runs = {}

const pct = (hit: number, of: number): string =>
  of === 0 ? '-' : `${Math.round((hit / of) * 100)}%`

const signed = (x: number, digits: number): string => (x > 0 ? '+' : '') + x.toFixed(digits)

// Theoretical result of the closed trades of a row, in R; the average per trade in the tooltip
function PnlCell({ pnl }: { pnl: Pnl | undefined }): React.JSX.Element {
  if (!pnl || pnl.closed === 0) return <td>-</td>
  const avg = pnl.r / pnl.closed
  return (
    <td
      className={pnl.r > 0 ? 'hb-pos' : pnl.r < 0 ? 'hb-neg' : ''}
      title={`${signed(avg, 2)}R ${t('hbPnlAvg')} · ${pnl.closed} ${t('hbPnlClosed')}`}
    >
      {signed(pnl.r, 1)}R
    </td>
  )
}

// The tabs other than Harmonics: an entry, a stop and three targets per trade, the same rules on every symbol. tip:
// what target i stands for with the settings typed (column title tooltip)
const TRADE_TABS: Record<
  TradeTab,
  {
    sections: [TextKey, TextKey | null]
    order: readonly { id: string; name: string }[]
    logic: string[]
    tip: (v: TabValues, i: number) => string
  }
> = {
  chart: {
    sections: ['hbBreakout', null],
    order: CHART_PATTERNS,
    logic: chartPatternLogic,
    tip: (v, i) => {
      const x = setting(v, `t${i + 1}`)
      return x === 0 ? t('hbTipAutoHeight') : `${x} × ${t('hbTipHeight')}`
    }
  },
  candles: {
    sections: ['hbAllCandles', null],
    order: CANDLE_PATTERNS,
    logic: candleLogic,
    tip: (v, i) => `${setting(v, `t${i + 1}`)}:1 ${t('hbTipRr')}`
  },
  gaps: {
    sections: ['hbGapFill', 'hbGapRetest'],
    order: GAP_ROWS,
    logic: gapLogic,
    tip: (v, i) =>
      `${t('hbGapFill')}: ${setting(v, `f${i + 1}`)}% ${t('hbTipFilled')}\n${t('hbGapRetest')}: ${setting(v, `t${i + 1}`)}:1 ${t('hbTipRr')}`
  },
  fib: {
    sections: ['hbAllLevels', null],
    order: FIB_ROWS,
    logic: fibLogic,
    tip: (v, i) => `${setting(v, `t${i + 1}`)} ${t('hbTipExt')}`
  },
  divergence: {
    sections: ['hbAllDivergences', null],
    order: DIVERGENCE_ROWS,
    logic: divergenceLogic,
    tip: (v, i) => `${setting(v, `t${i + 1}`)}:1 ${t('hbTipRr')}`
  }
}
// The drawings whose settings a tab can copy (MC Candles has none in common)
const TAB_DRAWING: Record<PatternEngine, (native: ScriptDef['native']) => boolean> = {
  harmonics: (n) => n === 'autoHarmonics',
  chart: isChartNative,
  candles: () => false,
  gaps: (n) => n === 'autoGaps',
  fib: (n) => n === 'autoFib',
  divergence: (n) => n === 'autoDivergences'
}
const runKey = (tab: PatternEngine, v: TabValues, axisLog: boolean | null, bars: number): string =>
  `${bars}|${settingsKey(tab, v, axisLog)}`
const TAB_LABEL: Record<PatternEngine, TextKey> = {
  harmonics: 'hbTabHarmonics',
  chart: 'hbTabChart',
  candles: 'hbTabCandles',
  gaps: 'hbTabGaps',
  fib: 'hbTabFib',
  divergence: 'hbTabDivergence'
}

// The trades counted in the figures shown (patterns ticked, both sections), named as in the table
const countedTrades = (
  r: HbTfResult,
  excluded: readonly string[],
  names: ReadonlyMap<string, string>
): ChartTrade[] =>
  r.trades
    .filter((x) => !excluded.includes(x.id))
    .map((x) => ({ ...x, name: names.get(`${x.perfect ? '2' : '1'}|${x.id}`) ?? x.id }))

// What differs between the tabs: the sections of a block, the order of the patterns, the target columns
interface TabLook {
  sections: [string, string] // labels of the first (and ★) sections
  order: readonly { id: string; name: string }[]
  targets: number[] // indices of the target columns shown
  targetTips: string[]
  excluded: readonly string[] // patterns unticked in this tab: left out of the totals
  onPattern: (id: string | null) => void // tick / untick a pattern; null ticks them all again
}

function PatternsPanel({
  providerId,
  symbol,
  timeframe,
  indicators,
  logScale,
  openSymbol
}: PanelProps): React.JSX.Element {
  const [rawPrefs, setRawPrefs] = usePref<unknown>('harmonicsBacktest', null)
  const prefs = useMemo(() => sanitizeHbPrefs(rawPrefs), [rawPrefs])
  const setPrefs = useCallback((p: HbPrefs) => setRawPrefs(p), [setRawPrefs])
  const tab = prefs.tab
  const [runs, setRuns] = useState<Runs>(keptRuns)
  const [running, setRunning] = useState<PatternEngine | null>(null)
  const [expanded, setExpanded] = useState<Set<Timeframe>>(new Set())
  const [expandAll, setExpandAll] = useState(false)
  const [totalOpen, setTotalOpen] = useState(true)
  const runningRef = useRef(false)
  // A timeframe unticked after a run leaves the table and All TFs without running again; ticking it back
  // shows its result again. A timeframe the run did not compute needs a new run.
  const tabTfs = prefs.timeframes[tab]
  const ranTfs = runs[tab]?.timeframes ?? null // null: no run yet in this tab
  const run = useMemo(() => {
    const r = runs[tab]
    return r ? { ...r, timeframes: r.timeframes.filter((tf) => tabTfs.includes(tf)) } : null
  }, [runs, tab, tabTfs])

  // The drawings of the active chart (its own list, or the auto drawings) with the settings of this tab
  const drawings = useMemo(
    () =>
      (indicators?.active ?? []).flatMap((inst) => {
        const def = indicators?.byId.get(inst.scriptId)
        return def && TAB_DRAWING[tab](def.native ?? def.editedNative)
          ? [
              {
                name: def.name,
                inputs: inputValues(def.code, inst.inputs),
                edited: def.editedNative !== undefined
              }
            ]
          : []
      }),
    [indicators, tab]
  )
  // Several (chart patterns): the first one that has an input gives its value
  const drawn = useMemo<TabValues>(
    () => Object.assign({}, ...drawings.map((d) => d.inputs).reverse()),
    [drawings]
  )
  const values = useMemo<TabValues>(
    () =>
      tab !== 'harmonics'
        ? prefs.settings[tab]
        : (prefs.harmonics ??
          copiedSettings(tab, tabSettingsOf(tab, {}), {
            ...drawn,
            [PATTERN_ENTRY]: HARMONIC_TIMINGS[prefs.harmonicEntry]
          })),
    [tab, prefs, drawn]
  )
  const withSettings = (v: TabValues): HbPrefs =>
    tab === 'harmonics'
      ? { ...prefs, harmonics: tabSettingsOf(tab, v) }
      : { ...prefs, settings: { ...prefs.settings, [tab]: tabSettingsOf(tab, v) } }
  const key = runKey(tab, values, logScale ?? null, prefs.maxBars)
  const outdated = run !== null && run.settingsKey !== key

  useEffect(() => {
    keptRuns = runs
  }, [runs])
  // Closing the panel ends a run still going
  useEffect(
    () => () => {
      if (runningRef.current) void window.api.patternsStop()
    },
    []
  )

  const canRun = tabTfs.length > 0
  const start = async (): Promise<void> => {
    if (!canRun) return
    const engine = tab
    if (engine === 'harmonics' && !prefs.harmonics) setPrefs(withSettings(values))
    const timeframes = hbTimeframes(tabTfs)
    const patch = (f: (r: RunState) => RunState): void =>
      setRuns((all) => {
        const r = all[engine]
        return r ? { ...all, [engine]: f(r) } : all
      })
    setRuns((all) => ({
      ...all,
      [engine]: {
        engine,
        providerId,
        symbol,
        timeframes,
        phases: {},
        started: Date.now(),
        results: {},
        stopped: false,
        error: null,
        settings: values,
        settingsKey: key
      }
    }))
    setRunning(engine)
    runningRef.current = true
    const off = window.api.onPatternsProgress((p) =>
      patch((r) => ({
        ...r,
        phases: { ...r.phases, [p.timeframe]: p.phase },
        results: p.result ? { ...r.results, [p.timeframe]: p.result } : r.results
      }))
    )
    try {
      const res = await window.api.patternsBacktest({
        engine,
        providerId,
        symbol,
        timeframes,
        values,
        axisLog: logScale ?? null,
        maxBars: prefs.maxBars
      })
      // The answer carries every result: the progress event of the last timeframe may land after it (an IPC event
      // and an invoke reply are not ordered) and was lost once the listener was off, the row stuck on Computing
      patch((r) =>
        res.ok
          ? {
              ...r,
              stopped: res.stopped,
              phases: {
                ...r.phases,
                ...Object.fromEntries(res.results.map((x) => [x.timeframe, 'done' as const]))
              },
              results: {
                ...r.results,
                ...Object.fromEntries(res.results.map((x) => [x.timeframe, x]))
              }
            }
          : { ...r, error: res.error }
      )
    } catch (e) {
      patch((r) => ({ ...r, error: errorText(e) }))
    } finally {
      off()
      runningRef.current = false
      setRunning(null)
    }
  }

  const toggleTf = (tf: Timeframe): void =>
    setPrefs({
      ...prefs,
      timeframes: {
        ...prefs.timeframes,
        [tab]: tabTfs.includes(tf) ? tabTfs.filter((x) => x !== tf) : [...tabTfs, tf]
      }
    })
  // A timeframe typed in Custom: kept in this tab, ticked; removing it unticks it
  const customTfs = prefs.custom[tab]
  const addCustom = (tf: Timeframe): void =>
    setPrefs({
      ...prefs,
      custom: HB_TIMEFRAMES.includes(tf)
        ? prefs.custom
        : { ...prefs.custom, [tab]: hbTimeframes([...customTfs, tf]) },
      timeframes: { ...prefs.timeframes, [tab]: hbTimeframes([...tabTfs, tf]) }
    })
  const removeCustom = (tf: Timeframe): void =>
    setPrefs({
      ...prefs,
      custom: { ...prefs.custom, [tab]: customTfs.filter((x) => x !== tf) },
      timeframes: { ...prefs.timeframes, [tab]: tabTfs.filter((x) => x !== tf) }
    })
  const toggleExpand = (tf: Timeframe): void =>
    setExpanded((s) => {
      const next = new Set(s)
      if (next.has(tf)) next.delete(tf)
      else next.add(tf)
      return next
    })

  // The columns describe the run shown. Harmonics: the targets set above 0 (T1, T2, T3); the other tabs: always three.
  const ranWith = run?.settings ?? values
  const base = useMemo<Omit<TabLook, 'excluded' | 'onPattern'>>(
    () =>
      tab !== 'harmonics'
        ? {
            sections: [
              t(TRADE_TABS[tab].sections[0]),
              TRADE_TABS[tab].sections[1] ? t(TRADE_TABS[tab].sections[1] as TextKey) : ''
            ],
            order: TRADE_TABS[tab].order,
            targets: [0, 1, 2],
            targetTips: [0, 1, 2].map((i) => TRADE_TABS[tab].tip(ranWith, i))
          }
        : {
            sections: [t('hbFair'), t('hbPerfect')],
            order: HARMONIC_TABLE,
            targets: [0, 1, 2].filter((i) => setting(ranWith, `T${i + 1}`) > 0),
            targetTips: [0, 1, 2].map(
              (i) =>
                `${setting(ranWith, `T${i + 1}`)} ${t('hbTipRetrace')} ${String(ranWith['Retracement of'])}`
            )
          },
    [tab, ranWith]
  )
  const excluded = prefs.excluded[tab]
  const look = useMemo<TabLook>(
    () => ({
      ...base,
      excluded,
      onPattern: (id) =>
        setPrefs({
          ...prefs,
          excluded: {
            ...prefs.excluded,
            [tab]:
              id === null
                ? []
                : excluded.includes(id)
                  ? excluded.filter((x) => x !== id)
                  : [...excluded, id]
          }
        })
    }),
    [base, excluded, prefs, setPrefs, tab]
  )

  // Marks on the chart: the trades of the table shown, while the panel is on screen (on a phone the panel covers the
  // chart: they stay when it closes)
  const onScreen = useContext(PanelShownContext)
  const phone = usePhone()
  const marked = useMemo(() => {
    if (!prefs.onChart || prefs.seasonality || !run) return null
    const names = new Map(
      look.order.flatMap(({ id, name }) => [
        [`1|${id}`, tab === 'gaps' ? `${look.sections[0]} ${name}` : name] as const,
        [`2|${id}`, tab === 'gaps' ? `${look.sections[1]} ${name}` : `★ ${name}`] as const
      ])
    )
    return {
      providerId: run.providerId,
      symbol: run.symbol,
      byTimeframe: Object.fromEntries(
        run.timeframes.flatMap((tf) => {
          const r = run.results[tf]
          return r ? [[tf, countedTrades(r, look.excluded, names)]] : []
        })
      )
    }
  }, [prefs.onChart, prefs.seasonality, run, look, tab])
  useEffect(() => {
    setPatternTrades(onScreen || phone ? marked : null)
  }, [marked, onScreen, phone])
  useEffect(() => () => setPatternTrades(null), [])
  // Next to the option: how many trades this chart gets, or why it has none
  const here =
    !marked || running === tab
      ? null
      : marked.providerId !== providerId || marked.symbol !== symbol
        ? t('hbOnChartSymbol')
        : marked.byTimeframe[timeframe]
          ? `${marked.byTimeframe[timeframe].length.toLocaleString('en-US')} ${t('hbOnChartTrades')} ${timeframeLabel(timeframe)}`
          : t('hbOnChartNoTf').replace('{tf}', timeframeLabel(timeframe))
  const tabs = (
    <Tabs<PatternEngine | 'seasonality'>
      value={prefs.seasonality ? 'seasonality' : tab}
      options={[
        ...PATTERN_ENGINES.map((id) => ({ value: id, label: t(TAB_LABEL[id]) })),
        { value: 'seasonality', label: t('seaTab') }
      ]}
      onChange={(id) =>
        setPrefs(
          id === 'seasonality'
            ? { ...prefs, seasonality: true }
            : { ...prefs, tab: id, seasonality: false }
        )
      }
    />
  )
  if (prefs.seasonality)
    return (
      <div className="hb">
        {tabs}
        <SeasonalityTab providerId={providerId} symbol={symbol} openSymbol={openSymbol} />
      </div>
    )

  return (
    <div className="hb">
      {tabs}
      <div className="hb-head">
        <span className="hb-symbol" title={symbol}>
          {symbolLabel(providerId, symbol)}
        </span>
        {running !== null ? (
          <button className="pill danger" onClick={() => void window.api.patternsStop()}>
            {t('hbStop')}
          </button>
        ) : (
          <button
            className="pill on"
            title={t('hbRunTip')}
            disabled={!canRun}
            onClick={() => void start()}
          >
            {t('hbRun')}
          </button>
        )}
      </div>

      <Settings
        key={tab}
        tab={tab}
        v={values}
        logic={[
          ...(tab === 'harmonics'
            ? backtestLogic(
                values.Entry === 'Zone middle' ? 'middle' : 'edge',
                harmonicTiming(values)
              )
            : TRADE_TABS[tab].logic),
          ...EXIT_LOGIC
        ]}
        copyFrom={[...new Set(drawings.map((d) => d.name))].join(', ')}
        onChange={(v) => setPrefs(withSettings(v))}
        onCopy={() => setPrefs(withSettings(copiedSettings(tab, values, drawn)))}
      />

      <div className="hb-tfs">
        {[...HB_TIMEFRAMES, ...customTfs].map((tf) => {
          const custom = customTfs.includes(tf)
          const tips = [
            custom ? t('hbCustomTfTip') : '',
            ranTfs && !ranTfs.includes(tf) && tabTfs.includes(tf) ? t('hbTfNewTip') : ''
          ].filter((x) => x !== '')
          return (
            <button
              key={tf}
              className={
                'pill' +
                (tabTfs.includes(tf) ? ' on' : '') +
                (custom ? ' hb-tf-custom' : '') +
                (ranTfs && !ranTfs.includes(tf) ? ' hb-tf-new' : '')
              }
              title={tips.length > 0 ? tips.join('\n') : undefined}
              onClick={() => toggleTf(tf)}
            >
              {timeframeLabel(tf)}
              {custom && (
                <span
                  className="hb-tf-x"
                  title={t('hbCustomRemove')}
                  onClick={(e) => {
                    e.stopPropagation()
                    removeCustom(tf)
                  }}
                >
                  ×
                </span>
              )}
            </button>
          )
        })}
        <CustomTf onAdd={addCustom} />
      </div>
      {drawings
        .filter((d) => d.edited)
        .map((d) => (
          <div key={d.name} className="hb-note">
            {t('indPatternsEdited').replace('{name}', d.name)}
          </div>
        ))}
      <div className="hb-options">
        <label title={t('hbBarsTip')}>
          {t('hbBars')}{' '}
          <select
            value={prefs.maxBars}
            onChange={(e) => setPrefs({ ...prefs, maxBars: Number(e.target.value) })}
          >
            {HB_BAR_CHOICES.map((b) => (
              <option key={b} value={b}>
                {b.toLocaleString('en-US')}
              </option>
            ))}
          </select>
        </label>
        {running === tab && runs[tab] && <RunProgress run={runs[tab]} />}
        <button
          className="pill"
          title={t('hbExpandAllTip')}
          onClick={() => {
            if (expandAll) {
              setExpanded(new Set())
              setTotalOpen(false)
            } else setTotalOpen(true)
            setExpandAll(!expandAll)
          }}
        >
          {t(expandAll ? 'hbCollapseAll' : 'hbExpandAll')}
        </button>
      </div>

      <div className="hb-options">
        <label className="hb-flag" title={t('hbOnChartTip')}>
          <input
            type="checkbox"
            checked={prefs.onChart}
            onChange={(e) => setPrefs({ ...prefs, onChart: e.target.checked })}
          />
          {t('hbOnChart')}
        </label>
        {here && <span className="hb-note">{here}</span>}
      </div>

      {run === null ? (
        <div className="hb-note">{t('hbEmpty')}</div>
      ) : (
        <>
          {(run.providerId !== providerId || run.symbol !== symbol) && (
            <div className="hb-note">{symbolLabel(run.providerId, run.symbol)}</div>
          )}
          {run.error && <div className="hb-error">{run.error}</div>}
          {run.stopped && <div className="hb-note">{t('hbStopped')}</div>}
          {outdated && <div className="hb-note hb-outdated">{t('hbOutdated')}</div>}
          <div className={'hb-scroll' + (outdated ? ' hb-old' : '')}>
            <table className="hb-table">
              <thead>
                <tr>
                  <th className="hb-left">{t('hbTf')}</th>
                  <th className="hb-left">{t(tab === 'harmonics' ? 'hbZone' : 'hbPattern')}</th>
                  <th>n</th>
                  {look.targets.map((i) => (
                    <th key={i} title={look.targetTips[i] || undefined}>
                      T{i + 1}
                    </th>
                  ))}
                  <th>{t('hbOpen')}</th>
                  <th title={t('hbPnlTip')}>{t('hbPnl')}</th>
                </tr>
              </thead>
              <tbody>
                <GrandTotal
                  run={run}
                  look={look}
                  open={totalOpen}
                  onToggle={() => setTotalOpen(!totalOpen)}
                />
                {run.timeframes.map((tf) => (
                  <TfRows
                    key={tf}
                    tf={tf}
                    phase={run.phases[tf]}
                    result={run.results[tf]}
                    look={look}
                    open={expandAll || expanded.has(tf)}
                    onToggle={() => toggleExpand(tf)}
                  />
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </div>
  )
}

// The Custom pill: opens a small field where a timeframe is typed (7m, 90m, 3h, 2d), Enter adds it, Escape closes
function CustomTf({ onAdd }: { onAdd: (tf: Timeframe) => void }): React.JSX.Element {
  const [open, setOpen] = useState(false)
  const [bad, setBad] = useState(false)
  if (!open)
    return (
      <button className="pill hb-tf-custom" title={t('hbCustomTip')} onClick={() => setOpen(true)}>
        {t('hbCustom')}
      </button>
    )
  return (
    <input
      autoFocus
      className={'hb-num hb-tf-input' + (bad ? ' bad' : '')}
      placeholder="3h"
      title={t('hbCustomTip')}
      onChange={() => setBad(false)}
      onBlur={() => setOpen(false)}
      onKeyDown={(e) => {
        if (e.key === 'Escape') setOpen(false)
        if (e.key !== 'Enter') return
        const raw = e.currentTarget.value.trim()
        const tf = /^\d+[dD]$/.test(raw) ? raw.toLowerCase() : raw
        if (!isHbTimeframe(tf)) return setBad(true)
        onAdd(tf)
        setOpen(false)
      }}
    />
  )
}

// While a run goes: a bar filled by the timeframes done (a striped stripe moving: still working), the share done, the
// timeframe at work and the time since Run
function RunProgress({ run }: { run: RunState }): React.JSX.Element {
  const [now, setNow] = useState(Date.now())
  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), 1000)
    return () => window.clearInterval(id)
  }, [])
  const total = run.timeframes.length
  const done = run.timeframes.filter((tf) => run.phases[tf] === 'done').length
  const current = run.timeframes.find(
    (tf) => run.phases[tf] === 'loading' || run.phases[tf] === 'computing'
  )
  const share = total === 0 ? 0 : done / total
  const secs = Math.max(0, Math.floor((now - run.started) / 1000))
  const elapsed = `${Math.floor(secs / 60)}:${String(secs % 60).padStart(2, '0')}`
  const doing =
    current === undefined
      ? ''
      : `${timeframeLabel(current)} ${t(run.phases[current] === 'loading' ? 'hbLoading' : 'hbComputing')}`
  return (
    <span
      className="hb-progress"
      title={`${done} / ${total} ${t('hbTfsCounted')}${doing ? ` · ${doing}` : ''} · ${elapsed}`}
    >
      <span className="hb-progress-bar">
        <span style={{ width: `${Math.round(share * 100)}%` }} />
      </span>
      <span className="hb-progress-text">
        {Math.round(share * 100)}%{current !== undefined ? ` · ${timeframeLabel(current)}` : ''} ·{' '}
        {elapsed}
      </span>
    </span>
  )
}

function TfRows({
  tf,
  phase,
  result,
  look,
  open,
  onToggle
}: {
  tf: Timeframe
  phase: HbPhase | undefined
  result: HbTfResult | undefined
  look: TabLook
  open: boolean
  onToggle: () => void
}): React.JSX.Element {
  const width = 4 + look.targets.length
  const label = timeframeLabel(tf)
  const whole = (text: string, cls = ''): React.JSX.Element => (
    <tr className={'hb-tf-first ' + cls}>
      <td className="hb-left hb-tf">{label}</td>
      <td className="hb-left hb-msg" colSpan={width}>
        {text}
      </td>
    </tr>
  )
  if (!result)
    return whole(
      phase === 'loading'
        ? t('hbLoading')
        : phase === 'computing'
          ? t('hbComputing')
          : t('hbWaiting'),
      'hb-pending'
    )
  if (result.status === 'unsupported') return whole(t('hbUnsupported'), 'hb-dim')
  if (result.status === 'error') return whole(result.error ?? '', 'hb-dim')
  const dim = result.status === 'short' ? ' hb-dim' : ''
  const barsText =
    result.status === 'short'
      ? `${result.bars} ${t('hbBarsShort')}`
      : `${result.bars.toLocaleString('en-US')} ${t('hbBarsSince')} ${result.from !== null ? formatTime(result.from, false) : ''}`
  if (result.fair.length === 0 || result.fair[0].n === 0)
    return whole(`${t('hbNoZone')} · ${barsText}`, dim)

  return (
    <ResultLines
      head={label}
      sub={result.bars.toLocaleString('en-US')}
      tip={barsText}
      fair={withoutPatterns(result.fair, look.excluded)}
      perfect={withoutPatterns(result.perfect, look.excluded)}
      look={look}
      open={open}
      onToggle={onToggle}
      cls={dim}
    />
  )
}

// Every timeframe computed, added up: the total, then one row per pattern (open by default)
function GrandTotal({
  run,
  look,
  open,
  onToggle
}: {
  run: RunState
  look: TabLook
  open: boolean
  onToggle: () => void
}): React.JSX.Element | null {
  const done = run.timeframes
    .map((tf) => run.results[tf])
    .filter((r): r is HbTfResult => r !== undefined && r.fair.length > 0)
  if (done.length < 2 || !done.some((r) => r.fair[0]?.n > 0)) return null
  const fair = sumResultRows(
    done.map((r) => withoutPatterns(r.fair, look.excluded)),
    look.order
  )
  const names = done.map((r) => timeframeLabel(r.timeframe)).join(', ')
  return (
    <ResultLines
      head={t('hbGrandTotal')}
      sub={`${done.length} ${t('hbTfsCounted')}`}
      tip={`${t('hbGrandTotalTip')}\n${names}`}
      fair={fair}
      perfect={sumResultRows(
        done.map((r) => withoutPatterns(r.perfect, look.excluded)),
        look.order
      )}
      look={look}
      open={open}
      onToggle={onToggle}
      cls=" hb-grand"
    />
  )
}

// The rows of one block: Fair then ★ Perfect, the total row of each, or every pattern when open
function ResultLines({
  head,
  sub,
  tip,
  fair,
  perfect,
  look,
  open,
  onToggle,
  cls
}: {
  head: string
  sub: string
  tip: string
  fair: ResultRow[]
  perfect: ResultRow[]
  look: TabLook
  open: boolean
  onToggle: () => void
  cls: string
}): React.JSX.Element {
  const sections: { zone: string; rows: ResultRow[]; perfect: boolean }[] = [
    { zone: look.sections[0], rows: fair, perfect: false },
    ...(perfect.length > 0 && perfect[0].n > 0
      ? [{ zone: look.sections[1], rows: perfect, perfect: true }]
      : [])
  ]
  const lines = sections.flatMap((s) =>
    (open ? s.rows : s.rows.slice(0, 1)).map((r) => ({ r, zone: s.zone, perfect: s.perfect }))
  )
  return (
    <>
      {lines.map(({ r, zone, perfect }, k) => (
        <tr
          key={`${zone}:${r.id}`}
          className={
            (k === 0 ? 'hb-tf-first' : '') +
            (r.id === 'all' ? ' hb-total' : ' hb-pattern') +
            (perfect ? ' hb-perfect' : '') +
            (look.excluded.includes(r.id) ? ' hb-off' : '') +
            cls
          }
        >
          {k === 0 && (
            <td
              className="hb-left hb-tf hb-click"
              rowSpan={lines.length}
              title={`${tip}\n${t('hbExpandTip')}`}
              onClick={onToggle}
            >
              <span className="hb-caret">{open ? '▾' : '▸'}</span>
              {head}
              <div className="hb-bars">{sub}</div>
            </td>
          )}
          <td className="hb-left">
            {r.id !== 'all' ? (
              <label className="hb-pick" title={t('hbPatternTickTip')}>
                <input
                  type="checkbox"
                  checked={!look.excluded.includes(r.id)}
                  onChange={() => look.onPattern(r.id)}
                />
                {r.name}
              </label>
            ) : look.excluded.length > 0 ? (
              <span className="hb-pick" title={t('hbPatternsOutTip')}>
                {zone}
                <button className="hb-reset" onClick={() => look.onPattern(null)}>
                  −{look.excluded.length}
                </button>
              </span>
            ) : (
              zone
            )}
          </td>
          <td>{r.n}</td>
          {look.targets.map((i) => (
            <td key={i} title={`${r.targets[i].hit} / ${r.targets[i].decided}`}>
              {pct(r.targets[i].hit, r.targets[i].decided)}
            </td>
          ))}
          <td>{r.open}</td>
          <PnlCell pnl={r.pnl} />
        </tr>
      ))}
    </>
  )
}

export default PatternsPanel

const PARTS: { id: SettingPart; label: TextKey }[] = [
  { id: 'entry', label: 'hbPartEntry' },
  { id: 'exit', label: 'hbPartExit' },
  { id: 'detection', label: 'hbPartDetection' },
  { id: 'patterns', label: 'hbPartPatterns' }
]

// The settings of a tab: the main ones in as few lines as the pane width allows (the Divergences oscillator first, the
// logic tooltip last), the others in the block More settings, by section
function Settings({
  tab,
  v,
  logic,
  copyFrom,
  onChange,
  onCopy
}: {
  tab: PatternEngine
  v: TabValues
  logic: string[]
  copyFrom: string // names of the drawings on the chart with the same settings, '' = none
  onChange: (v: TabValues) => void
  onCopy: () => void
}): React.JSX.Element {
  const [open, setOpen] = useState(false)
  const [patterns, setPatterns] = useState(false)
  const osc = DIV_OSCILLATORS.find((o) => o.id === v.osc)
  const partOf = (part: SettingPart): SettingGroup[] =>
    TAB_SETTINGS[tab].filter((g) => (g.part ?? 'main') === part)
  const defaults = useMemo(() => tabSettingsOf(tab, {}), [tab])
  const changedIn = (groups: SettingGroup[]): number =>
    groups
      .flatMap((g) => g.fields)
      .filter((f) => f.when?.(v) !== false && v[f.key] !== defaults[f.key]).length
  const more = changedIn(TAB_SETTINGS[tab].filter((g) => (g.part ?? 'main') !== 'main'))
  const groupsOf = (part: SettingPart): React.JSX.Element[] =>
    partOf(part).map((g) => (
      <SettingGroupRow key={g.fields[0].key} g={g} v={v} onChange={onChange} />
    ))
  return (
    <>
      <div className="hb-params">
        {tab === 'divergence' && (
          <span className="hb-group" title={t('hbOscTip')}>
            <select
              value={String(v.osc)}
              onChange={(e) => onChange({ ...v, osc: e.target.value, length: NaN })}
            >
              {DIV_OSCILLATORS.map((o) => (
                <option key={o.id} value={o.id}>
                  {o.id}
                </option>
              ))}
            </select>
            {osc?.length != null && (
              <NumField
                f={DIV_LENGTH}
                value={setting(v, 'length')}
                title={t('hbOscLengthTip')}
                onCommit={(x) => onChange({ ...v, length: x })}
              />
            )}
          </span>
        )}
        {groupsOf('main')}
        <InfoDot text={logic} align="right" />
      </div>
      <div className="hb-more-head">
        <button className="hb-fold" aria-expanded={open} onClick={() => setOpen(!open)}>
          <span className="hb-caret">{open ? '▾' : '▸'}</span>
          {t('hbMore')}
          {more > 0 && <span title={t('hbMoreChangedTip')}> ({more})</span>}
        </button>
        {copyFrom !== '' && (
          <button
            className="hb-fold hb-side"
            title={`${t('hbCopyTip')}\n${copyFrom}`}
            onClick={onCopy}
          >
            {t('hbCopy')}
          </button>
        )}
        <button
          className={'hb-fold' + (copyFrom === '' ? ' hb-side' : '')}
          title={t('hbDefaultsTip')}
          onClick={() => onChange(defaults)}
        >
          {t('hbDefaults')}
        </button>
      </div>
      {open && (
        <div className="hb-more">
          {PARTS.filter((p) => partOf(p.id).length > 0).map((p) =>
            p.id !== 'patterns' ? (
              <div key={p.id} className="hb-params">
                <span className="hb-part">{t(p.label)}</span>
                {groupsOf(p.id)}
              </div>
            ) : (
              <div key={p.id} className="hb-ratios">
                <button
                  className="hb-fold"
                  aria-expanded={patterns}
                  title={t('hbPerfectRatiosTip')}
                  onClick={() => setPatterns(!patterns)}
                >
                  <span className="hb-caret">{patterns ? '▾' : '▸'}</span>
                  {t(p.label)}
                  {changedIn(partOf(p.id)) > 0 && ` (${changedIn(partOf(p.id))})`}
                </button>
                {patterns && groupsOf(p.id)}
              </div>
            )
          )}
        </div>
      )}
    </>
  )
}

// One labelled group of fields; nothing when none of them has an effect with the other settings
function SettingGroupRow({
  g,
  v,
  onChange
}: {
  g: SettingGroup
  v: TabValues
  onChange: (v: TabValues) => void
}): React.JSX.Element | null {
  const fields = g.fields.filter((f) => f.when?.(v) !== false)
  if (fields.length === 0) return null
  const tip = t(g.tip as TextKey)
  const set = (f: AnyField, x: InputValue): void => onChange({ ...v, [f.key]: x })
  return (
    <span className="hb-group" title={tip}>
      {g.label && t(g.label as TextKey)}
      {fields.map((f) => {
        const text = f.text ?? (f.label ? t(f.label as TextKey) : '')
        return isFlag(f) ? (
          <label key={f.key} className="hb-flag">
            <input
              type="checkbox"
              checked={v[f.key] === true}
              onChange={(e) => set(f, e.target.checked)}
            />
            {text}
          </label>
        ) : (
          <span key={f.key} className="hb-field">
            {text}
            {isChoice(f) ? (
              <select value={String(v[f.key])} onChange={(e) => set(f, e.target.value)}>
                {f.options.map((o) => (
                  <option key={o.value} value={o.value}>
                    {t(o.label as TextKey)}
                  </option>
                ))}
              </select>
            ) : (
              <NumField f={f} value={setting(v, f.key)} title={tip} onCommit={(x) => set(f, x)} />
            )}
          </span>
        )
      })}
    </span>
  )
}

// A small number input, committed on blur or Enter (sanitized by the caller); an "auto" field shows 0 as empty
function NumField({
  f,
  value,
  title,
  onCommit
}: {
  f: SettingField
  value: number
  title: string
  onCommit: (x: number) => void
}): React.JSX.Element {
  const shown = f.auto && value === 0 ? '' : String(value)
  return (
    <input
      key={shown}
      className="hb-num"
      type="number"
      min={f.auto ? 0 : f.min}
      max={f.max}
      step={f.step}
      defaultValue={shown}
      placeholder={f.auto ? t((f.empty ?? 'hbAuto') as TextKey) : undefined}
      title={title}
      onBlur={(e) => {
        const raw = e.target.value.trim()
        const x = raw === '' ? (f.auto ? 0 : NaN) : Number(raw)
        if (raw === shown) return
        e.target.value = shown // the committed value comes back sanitized
        onCommit(x)
      }}
      onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
    />
  )
}
