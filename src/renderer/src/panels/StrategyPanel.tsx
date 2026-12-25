import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { PineEditor } from '../components/LazyPine'
import InfoDot from '../components/InfoDot'
import { TrashIcon } from '../components/Icons'
import { useProviders } from '../lib/useProviders'
import { t, type TextKey } from '../i18n'
import { focusChart } from '../lib/chartFocus'
import { ratioTip } from '../lib/ratioTips'
import {
  clearStrategyMarks,
  marksKey,
  setStrategyMarks,
  setValueView,
  showStrategyMarks,
  useMarksView,
  useValueView
} from '../lib/strategyMarks'
import { formatDay, formatPercent, formatPrice, money, reportDay } from '../lib/format'
import { usePref } from '../lib/usePref'
import { useUnsaved } from '../lib/unsaved'
import { askConfirm, showNotice } from '../components/ConfirmHost'
import NumberInput from '../components/NumberInput'
import Tabs from '../components/Tabs'
import Tile from '../components/Tile'
import { symbolLabel } from '../lib/symbolLabel'
import { TIMEFRAME_GROUPS, timeframeLabel } from '../lib/timeframes'
import { usePopover } from '../lib/usePopover'
import SymbolSearch from '../components/SymbolSearch'
import type { Timeframe } from '../../../shared/types'
import {
  EXAMPLE_STRATEGY,
  MAX_STRATEGIES,
  sanitizeSettings,
  totalReturnPct,
  sanitizeStrategies,
  type SavedStrategy,
  type StrategyReport,
  type StrategySettings
} from '../../../shared/strategy'
import {
  emptyRuleSet,
  ruleScriptIds,
  ruleTradeTimeframe,
  type RuleSet
} from '../../../shared/ruleStrategy'
import StrategyRules from './StrategyRules'
import StrategyOptimize from './StrategyOptimize'
import StrategyEquity from './StrategyEquity'
import StrategyDetails from './StrategyDetails'
import { applyAxes, type OptAxis } from '../../../shared/optimize'
import type { InputValue } from '../../../shared/indicators'
import type { PanelProps } from './registry'
import SizeWarning, { SkippedWarning } from '../components/SizeWarning'
import { ruleSizes, scriptSizes, sizeRisk } from '../../../shared/orderSize'
import { newId } from '../../../shared/newId'

const SHOWN_TRADES = 100
const pct = formatPercent
// Title written in the strategy(...) declaration, when it is a plain string
const pineTitle = (code: string): string | undefined =>
  /\bstrategy\s*\(\s*(?:title\s*=\s*)?(["'])(.+?)\1/.exec(code)?.[2].slice(0, 60)
const ratio = (v: number | null): string => (v === null ? '—' : v.toFixed(2))

// Backtest of a Pine strategy() script on the symbol of the chart.
// The orders are played by the engine's own broker emulator, so the figures are the engine's, not an
// approximation of ours. What the panel sets (capital, order size, commission, slippage) is written into the
// strategy() declaration before the run.
// A strategy can also be built without Pine, from groups of conditions (StrategyRules): the main process writes
// its Pine code and the run is the same.
function StrategyPanel({
  providerId: chartProvider,
  symbol: chartSymbol,
  timeframe: chartTimeframe,
  profileId,
  indicators,
  openSymbol,
  headerSlot
}: PanelProps): React.JSX.Element {
  // What the backtest runs on: the active chart by default, or a symbol picked here (then daily by default)
  const [picked, setPicked] = useState<{ providerId: string; symbol: string } | null>(null)
  const [tfChoice, setTfChoice] = useState<Timeframe | null>(null) // null = the chart's (or D for a picked symbol)
  const providerId = picked?.providerId ?? chartProvider
  const symbol = picked?.symbol ?? chartSymbol
  const chartTf: Timeframe = picked ? '1d' : chartTimeframe
  const timeframe: Timeframe = tfChoice ?? chartTf
  // A rule strategy has no timeframe of its own: each condition picks one, the chart's by default (StrategyRules)
  const providers = useProviders()
  const search = usePopover()
  const [savedList, setSavedList, listRead] = usePref<unknown>('strategies', null)
  const list = useMemo(() => sanitizeStrategies(savedList), [savedList])
  const [savedSettings, setSavedSettings] = usePref<unknown>('strategySettings', null)
  const settings = useMemo(() => sanitizeSettings(savedSettings), [savedSettings])
  const [activeId, setActiveId] = useState<string | null>(null)
  const [code, setCode] = useState(EXAMPLE_STRATEGY)
  const [rules, setRules] = useState<RuleSet | null>(null) // null = a Pine strategy
  // inputs of a Pine strategy written by the optimizer (the code keeps its defaults); cleared with the strategy
  const [pineInputs, setPineInputs] = useState<Record<string, InputValue>>({})
  const [tab, setTab] = useState<'backtest' | 'optimize'>('backtest')
  const [optimizeOpened, setOptimizeOpened] = useState(false)
  const [opened, setOpened] = useState(0) // strategies opened so far: the optimizer starts again with each one
  // what the report is about: it stays on screen when the ticker or the strategy changes, and says so
  const [ran, setRan] = useState<{
    key: string
    providerId: string
    symbol: string
    timeframe: Timeframe
    report: StrategyReport
  } | null>(null)
  const report = ran?.report ?? null
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [editing, setEditing] = useState(false)
  const [unfolded, setUnfolded, unfoldedRead] = usePref<boolean>('strategyUnfolded', true) // as the button left it
  const [name, setName] = useState('')
  const aliveRef = useRef(true)
  const turnRef = useRef(0) // the run whose answer is waited for

  useEffect(() => {
    aliveRef.current = true
    return () => {
      aliveRef.current = false
    }
  }, [])

  // What is being edited against what is saved (or what a new one starts from): leaving it asks first
  const body = rules ? JSON.stringify(rules) : code
  const [base, setBase] = useState(EXAMPLE_STRATEGY)
  const { onDirty, leave } = useUnsaved()
  useEffect(() => onDirty(body !== base), [body, base, onDirty])
  const open = useCallback(
    (s: Pick<SavedStrategy, 'code' | 'name' | 'rules'>, id: string | null) => {
      setActiveId(id)
      setCode(s.code)
      setRules(s.rules ?? null)
      setBase(s.rules ? JSON.stringify(s.rules) : s.code)
      setPineInputs({})
      setName(s.name)
      setRan(null)
      setError(null)
      clearStrategyMarks()
      setOpened((n) => n + 1)
      turnRef.current++ // the answer of a run still going is not about this one
      setBusy(false)
    },
    []
  )
  const openNew = (s: Pick<SavedStrategy, 'code' | 'rules'>): void =>
    leave(() => {
      open({ ...s, name: '' }, null)
      setEditing(true)
    })
  // The panel opens on the first saved one
  const firstRef = useRef(true)
  useEffect(() => {
    if (!listRead || !unfoldedRead || !firstRef.current) return
    firstRef.current = false
    if (list.length > 0) open(list[0], list[0].id)
    setEditing(unfolded === true)
  }, [listRead, unfoldedRead, unfolded, list, open])

  const saveList = (next: SavedStrategy[]): void => setSavedList(next.length > 0 ? next : undefined)
  const saveSettings = (patch: Partial<StrategySettings>): void =>
    setSavedSettings(sanitizeSettings({ ...settings, ...patch }))

  // a rule strategy sends the code of the scripts its conditions name
  const scriptsOf = useCallback(
    (r: RuleSet | null): Record<string, string> => {
      const out: Record<string, string> = {}
      for (const id of r ? ruleScriptIds(r) : []) {
        const def = indicators?.scripts.find((x) => x.id === id)
        if (def) out[id] = def.code
      }
      return out
    },
    [indicators]
  )
  const scripts = useMemo(() => scriptsOf(rules), [scriptsOf, rules])
  const tradeTf = rules ? ruleTradeTimeframe(rules, chartTf) : timeframe

  const cleanName = name.replace(/\s+/g, ' ').trim().slice(0, 60) || t('stratUntitled')
  // Name of the backtest in the chart legend: the strategy's, else the title its code declares
  const marksName = name.trim() || rules ? cleanName : (pineTitle(code) ?? cleanName)

  // What a run is made of: the report on screen is outdated once it differs
  const keyOf = (r: RuleSet | null, inputs: Record<string, InputValue>): string =>
    JSON.stringify([
      providerId,
      symbol,
      r ? ruleTradeTimeframe(r, chartTf) : timeframe,
      r ?? [code, inputs],
      settings
    ])
  const outdated = ran !== null && ran.key !== keyOf(rules, pineInputs)

  // over: the rules / inputs just written by the optimizer (the state is not updated yet when the run starts)
  const run = useCallback(
    async (over?: { rules: RuleSet | null; inputs: Record<string, InputValue> }): Promise<void> => {
      const turn = ++turnRef.current
      setBusy(true)
      setError(null)
      const r = over ? over.rules : rules
      const inputs = over ? over.inputs : pineInputs
      // the trades are played on the lowest timeframe of the conditions (the strategy's when none picks its own)
      const tf = r ? ruleTradeTimeframe(r, chartTf) : timeframe
      const res = await window.api.runStrategy(
        r
          ? {
              providerId,
              symbol,
              timeframe: tf,
              code: '',
              rules: r,
              scripts: scriptsOf(r),
              settings
            }
          : { providerId, symbol, timeframe, code, inputs, settings }
      )
      if (!aliveRef.current || turn !== turnRef.current) return
      setBusy(false)
      if (res.ok) {
        setRan({ key: keyOf(r, inputs), providerId, symbol, timeframe: tf, report: res.report })
        // the chart of this symbol draws the entries and the exits under its bars
        setStrategyMarks(marksKey(profileId, providerId, symbol, tf), marksName, res.report)
      } else {
        setRan(null)
        clearStrategyMarks()
        setError(res.error)
      }
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps -- keyOf reads the same values
    [
      profileId,
      providerId,
      symbol,
      timeframe,
      chartTf,
      code,
      rules,
      pineInputs,
      settings,
      scriptsOf,
      marksName
    ]
  )

  // A cell of the optimization: its values written in the strategy (not saved), then the full backtest
  const applyOptimized = (axes: OptAxis[], values: number[]): void => {
    const next = applyAxes({ inputs: pineInputs, rules: rules ?? undefined }, axes, values)
    const r = next.rules ?? null
    const inputs = next.inputs ?? {}
    if (r) setRules(r)
    else setPineInputs(inputs)
    setTab('backtest')
    void run({ rules: r, inputs })
  }

  // A name already used by another saved strategy: saving overwrites that one (the button says so)
  const sameName = list.find(
    (s) => s.id !== activeId && s.name.toLowerCase() === cleanName.toLowerCase()
  )
  const save = (): void => {
    const clean = cleanName
    const saved = rules ? { code: '', rules } : { code, rules: undefined }
    if (sameName) {
      saveList(list.map((s) => (s.id === sameName.id ? { ...s, name: clean, ...saved } : s)))
      setActiveId(sameName.id)
    } else if (activeId && list.some((s) => s.id === activeId)) {
      saveList(list.map((s) => (s.id === activeId ? { ...s, name: clean, ...saved } : s)))
    } else if (list.length < MAX_STRATEGIES) {
      const id = newId()
      saveList([...list, { id, name: clean, ...saved }])
      setActiveId(id)
    } else return showNotice(t('stratFull').replace('{n}', String(MAX_STRATEGIES)))
    setBase(body)
  }

  // Centers a date of the report on the charts of its symbol, or opens the symbol there
  const showOnChart = (time: number): void => {
    if (ran && !focusChart({ providerId: ran.providerId, symbol: ran.symbol, time }))
      openSymbol(ran.providerId, ran.symbol)
  }

  const stat = (
    label: string,
    tip: string,
    value: string,
    tone?: number | null
  ): React.JSX.Element => <Tile key={label} label={label} tip={tip} value={value} tone={tone} />
  const setting = (
    label: TextKey,
    key: 'initialCapital' | 'qtyPercent' | 'commissionPct' | 'slippageTicks',
    min: number,
    max: number,
    step: number,
    tip?: TextKey
  ): React.JSX.Element => (
    <label className="al-field" title={tip && t(tip)}>
      <span className="st-label">{t(label)}</span>
      <NumberInput
        value={settings[key]}
        min={min}
        max={max}
        step={step}
        onChange={(v) => saveSettings({ [key]: v })}
      />
    </label>
  )

  // "Show on chart", at the right of the title of the pane as in Paper trading: same choice as the legend row and the
  // button of the top bar
  const marksView = useMarksView()
  const valueView = useValueView()
  const showMarks = (
    <label className="al-check paper-show-chart" title={t('stratShowOnChartTip')}>
      <input
        type="checkbox"
        checked={marksView === 'shown'}
        onChange={(e) => showStrategyMarks(e.target.checked)}
      />{' '}
      {t('stratShowOnChart')}
    </label>
  )

  const sizes = useMemo(() => (rules ? ruleSizes(rules) : scriptSizes(code)), [rules, code])
  // a quantity in units needs a price to be compared with the capital
  const wantsPrice = sizes.units > 0
  const [lastPrice, setLastPrice] = useState<{ key: string; price: number | null } | null>(null)
  const priceKey = `${providerId}:${symbol}`
  useEffect(() => {
    if (!wantsPrice) return
    let alive = true
    void window.api.getQuotes({ items: [{ providerId, symbol }] }).then((res) => {
      const q = res.ok ? res.quotes[0] : undefined
      if (alive) setLastPrice({ key: `${providerId}:${symbol}`, price: q?.ok ? q.last : null })
    })
    return () => {
      alive = false
    }
  }, [wantsPrice, providerId, symbol])
  const price = lastPrice?.key === priceKey ? lastPrice.price : null
  const risk = sizeRisk(settings, sizes, price)

  // The engines give 0 for a figure they cannot compute, and a Sortino of -1 without any trade
  const traded = report !== null && report.trades.length > 0
  const known = (v: number | null | undefined): number | null => (traded && v ? v : null)

  // compared with the buy & hold, which is not sold either: the position still open counts
  const total = report ? totalReturnPct(report) : 0

  const tradeDay = report ? reportDay(report) : formatDay

  return (
    <div
      className="strategy"
      onKeyDownCapture={(e) => {
        // Ctrl+Enter runs the backtest from anywhere in the panel, the code editor included
        if ((e.ctrlKey || e.metaKey) && e.key === 'Enter' && !busy && tab === 'backtest') {
          e.preventDefault()
          e.stopPropagation()
          void run()
        }
      }}
    >
      {headerSlot ? (
        createPortal(showMarks, headerSlot)
      ) : (
        <div className="paper-show-row">{showMarks}</div>
      )}
      <Tabs
        value={tab}
        options={[
          { value: 'backtest', label: t('stratTabBacktest'), title: t('stratTabBacktestTip') },
          { value: 'optimize', label: t('stratTabOptimize'), title: t('stratTabOptimizeTip') }
        ]}
        onChange={(id) => {
          setTab(id)
          if (id === 'optimize') setOptimizeOpened(true)
        }}
      />
      {/* what the backtest runs on: the active chart by default, or another symbol / timeframe chosen here */}
      <div className="strat-target">
        <span className="oc-label">{t('stratTicker')}</span>
        <div className="cmp-add" ref={search.ref}>
          <button
            className={'pill' + (search.open ? ' on' : '')}
            title={t('stratTickerTip')}
            onClick={() => search.setOpen(!search.open)}
          >
            {picked
              ? symbolLabel(providerId, symbol)
              : `${t('stratActiveChart')} (${symbolLabel(chartProvider, chartSymbol)})`}{' '}
            ▾
          </button>
          {search.open && (
            <div className="cmp-pop strat-search" ref={search.popRef}>
              <SymbolSearch
                providers={providers}
                providerId=""
                symbol=""
                onSelect={(pid, sym) => {
                  const isChart = pid === chartProvider && sym === chartSymbol
                  setPicked(isChart ? null : { providerId: pid, symbol: sym })
                  search.setOpen(false)
                }}
              />
            </div>
          )}
        </div>
        {picked && (
          <button
            className="cell-max"
            title={t('stratBackToChart')}
            onClick={() => setPicked(null)}
          >
            ×
          </button>
        )}
        {!rules && (
          <>
            <span className="oc-label">{t('stratTimeframe')}</span>
            <select
              className="tf-select"
              value={tfChoice ?? ''}
              onChange={(e) =>
                setTfChoice(e.target.value === '' ? null : (e.target.value as Timeframe))
              }
            >
              <option value="">
                {picked
                  ? `${t('stratTfDefault')} (D)`
                  : `${t('stratTfChart')} (${timeframeLabel(chartTimeframe)})`}
              </option>
              {TIMEFRAME_GROUPS.map((g) => (
                <optgroup key={g.labelKey} label={t(g.labelKey)}>
                  {g.items.map((o) => (
                    <option key={o.value} value={o.value}>
                      {o.label}
                    </option>
                  ))}
                </optgroup>
              ))}
            </select>
          </>
        )}
      </div>
      {/* start a new strategy (the main actions), or load a saved one */}
      <div className="wl-toolbar strat-start">
        <button
          className="pill on"
          title={t('stratNewRulesTip')}
          onClick={() => openNew({ code: '', rules: emptyRuleSet() })}
        >
          + {t('stratNewRules')}
        </button>
        <button
          className="pill on"
          title={t('stratNewPineTip')}
          onClick={() => openNew({ code: EXAMPLE_STRATEGY })}
        >
          + {t('stratNew')}
        </button>
        {list.length > 0 && (
          <>
            <span className="oc-label">{t('stratOrLoad')}</span>
            <select
              className="tf-select"
              value={activeId ?? ''}
              onChange={(e) => {
                const s = list.find((x) => x.id === e.target.value)
                if (s) leave(() => open(s, s.id))
              }}
            >
              {activeId === null && <option value="">{t('stratUnsaved')}</option>}
              {list.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
            {activeId && (
              <button
                className="icon-btn"
                title={t('stratDeleteTip').replace(
                  '{name}',
                  list.find((s) => s.id === activeId)?.name ?? ''
                )}
                onClick={() => {
                  const saved = list.find((s) => s.id === activeId)
                  if (!saved) return
                  void askConfirm(t('stratDeleteConfirm').replace('{name}', saved.name)).then(
                    (ok) => {
                      if (!ok) return
                      saveList(list.filter((s) => s.id !== saved.id))
                      setActiveId(null)
                    }
                  )
                }}
              >
                <TrashIcon />
              </button>
            )}
          </>
        )}
        <button
          className="pill"
          onClick={() => {
            setEditing(!editing)
            setUnfolded(!editing)
          }}
        >
          {rules
            ? editing
              ? t('stratHideRules')
              : t('stratShowRules')
            : editing
              ? t('stratHideCode')
              : t('stratShowCode')}
        </button>
        <InfoDot
          text={[t('stratTip'), t('stratRulesTip'), t('stratTfRulesTip'), t('stratLimits')]}
        />
      </div>

      {editing && (
        <>
          <div className="wl-toolbar">
            <input
              className="wl-input"
              value={name}
              placeholder={t('stratName')}
              onChange={(e) => setName(e.target.value)}
            />
            <button
              className={'pill' + (sameName ? ' danger' : '')}
              title={sameName ? t('stratOverwriteTip') : undefined}
              onClick={save}
            >
              {sameName ? t('stratOverwrite').replace('{name}', sameName.name) : t('lmSave')}
            </button>
          </div>
          {rules ? (
            <StrategyRules
              rules={rules}
              onChange={setRules}
              indicators={indicators}
              providerId={providerId}
              symbol={symbol}
              timeframe={chartTf}
              fromChart={!picked}
            />
          ) : (
            <div className="strat-editor">
              <PineEditor value={code} onChange={setCode} onSave={save} />
            </div>
          )}
        </>
      )}

      <div className="strat-settings">
        {setting('stratCapital', 'initialCapital', 1, 1e12, 100)}
        {setting('stratSize', 'qtyPercent', 1, 100, 5, 'stratSizeTip')}
        <SizeWarning risk={risk} />
        {setting('stratCommission', 'commissionPct', 0, 5, 0.01)}
        {setting('stratSlippage', 'slippageTicks', 0, 100, 1)}
        {/* period of the backtest: empty = the whole history the source gives, up to the latest bar */}
        <label className="al-field" title={t('stratPeriodTip')}>
          <span className="st-label">{t('stratFrom')}</span>
          <input
            type="date"
            className="wl-input"
            value={settings.fromDate}
            max={settings.toDate || undefined}
            onChange={(e) => saveSettings({ fromDate: e.target.value })}
          />
        </label>
        <label className="al-field" title={t('stratPeriodTip')}>
          <span className="st-label">{t('stratTo')}</span>
          <input
            type="date"
            className="wl-input"
            value={settings.toDate}
            min={settings.fromDate || undefined}
            onChange={(e) => saveSettings({ toDate: e.target.value })}
          />
        </label>
        {(settings.fromDate || settings.toDate) && (
          <button
            type="button"
            className="pill"
            title={t('stratAllHistoryTip')}
            onClick={() => saveSettings({ fromDate: '', toDate: '' })}
          >
            {t('stratAllHistory')}
          </button>
        )}
      </div>

      {/* kept once opened: its settings and its grid are there when the tab comes back */}
      {optimizeOpened && (
        <div style={{ display: tab === 'optimize' ? 'contents' : 'none' }}>
          <StrategyOptimize
            key={opened}
            providerId={providerId}
            symbol={symbol}
            timeframe={tradeTf}
            code={code}
            rules={rules}
            scripts={scripts}
            pineInputs={pineInputs}
            settings={settings}
            indicators={indicators}
            onApply={applyOptimized}
          />
        </div>
      )}
      {tab === 'backtest' && Object.keys(pineInputs).length > 0 && (
        <div className="wl-toolbar">
          <span className="wl-hint small">
            {t('stratOptInputs')}{' '}
            {Object.entries(pineInputs)
              .map(([k, v]) => `${k} = ${String(v)}`)
              .join(' · ')}
          </span>
          <button
            className="cell-max"
            title={t('stratOptInputsClear')}
            onClick={() => setPineInputs({})}
          >
            ×
          </button>
        </div>
      )}
      {tab === 'backtest' && (
        <>
          <div className="wl-toolbar">
            <button
              className="pill on"
              disabled={busy}
              title={t('stratRunTip')}
              onClick={() => void run()}
            >
              {busy ? t('stratRunning') : t('stratRun')}
            </button>
            <span className="wl-status">
              {ran
                ? `${symbolLabel(ran.providerId, ran.symbol)} · ${timeframeLabel(ran.timeframe)}`
                : `${symbolLabel(providerId, symbol)} · ${timeframeLabel(tradeTf)}`}
            </span>
          </div>

          {error && <div className="ds-warn">{error}</div>}
          {outdated && <div className="hb-note hb-outdated">{t('hbOutdated')}</div>}
          {report && (
            <div className={outdated ? 'strat-old' : undefined}>
              <SkippedWarning n={report.skippedEntries} />
              <div className="oc-grid">
                {stat(
                  t('stratNet'),
                  t('stratNetTip'),
                  `${money(report.netProfit)} (${pct(report.netProfitPct)})`,
                  report.netProfit
                )}
                {stat(
                  t('stratCagr'),
                  t('stratCagrTip'),
                  pct(known(report.cagr)),
                  known(report.cagr)
                )}
                {stat(t('stratEquity'), t('stratEquityTip'), money(report.equityFinal))}
                {stat(
                  t('stratDrawdown'),
                  t('optHelpDd'),
                  `${money(report.maxDrawdown)} (${report.maxDrawdownPct.toFixed(2)}%)`,
                  -1
                )}
                {stat(
                  t('stratTrades'),
                  t('stratTradesTip'),
                  `${report.trades.length} · ${report.winTrades}/${report.lossTrades}`
                )}
                {stat(
                  t('stratWinRate'),
                  t('optHelpWin'),
                  report.winRate === null ? '—' : `${report.winRate.toFixed(1)}%`
                )}
                {stat(t('stratProfitFactor'), t('optHelpPf'), ratio(report.profitFactor))}
                {stat(
                  t('stratSharpe'),
                  ratioTip('sharpe', known(report.sharpe), report),
                  ratio(known(report.sharpe))
                )}
                {stat(
                  t('stratSortino'),
                  ratioTip('sortino', known(report.sortino), report),
                  ratio(known(report.sortino))
                )}
                {stat(
                  t('stratBuyHold'),
                  t('stratHoldTip'),
                  pct(report.buyHoldPct),
                  report.buyHoldPct
                )}
              </div>
              <div className="strat-vs">
                {/* What the strategy made against doing nothing: the figure that decides whether it was worth it */}
                <div className="strat-vs-col" title={t('stratVsStrategyTip')}>
                  <span className="oc-label">{t('stratVsStrategy')}</span>
                  <b className={total >= 0 ? 'up' : 'down'}>
                    {pct(total)} · {money(report.equityFinal - report.initialCapital)}
                  </b>
                </div>
                <div className="strat-vs-col" title={t('stratHoldTip')}>
                  <span className="oc-label">{t('stratVsHold')}</span>
                  <b className={(report.buyHoldPct ?? 0) >= 0 ? 'up' : 'down'}>
                    {pct(report.buyHoldPct)} ·{' '}
                    {report.buyHoldPct === null
                      ? '—'
                      : money((report.buyHoldPct / 100) * report.initialCapital)}
                  </b>
                </div>
                <div className="strat-vs-col">
                  <span className="oc-label">{t('stratVsDiff')}</span>
                  <b className={total - (report.buyHoldPct ?? 0) >= 0 ? 'up' : 'down'}>
                    {pct(total - (report.buyHoldPct ?? 0))}
                  </b>
                </div>
              </div>
              <div className="wl-hint small">
                {t('stratRange')
                  .replace('{bars}', String(report.bars))
                  .replace('{from}', formatDay(report.from * 1000))
                  .replace('{to}', formatDay(report.to * 1000))}
              </div>
              <StrategyEquity report={report} />
              <label className="al-check" title={t('stratValueTip')}>
                <input
                  type="checkbox"
                  checked={valueView === 'shown'}
                  onChange={(e) => setValueView(e.target.checked ? 'shown' : 'removed')}
                />{' '}
                {t('stratValueOnChart')}
              </label>
              <StrategyDetails report={report} onShowTime={showOnChart} />
              {report.warnings.map((w) => (
                <div className="wl-hint small" key={w}>
                  {w}
                </div>
              ))}
              <div className="h-scroll">
                <table className="wl-table qt-table">
                  <thead>
                    <tr>
                      <th>{t('stratTrade')}</th>
                      <th className="num">{t('stratEntry')}</th>
                      <th className="num">{t('stratExit')}</th>
                      <th className="num">{t('stratProfit')}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {report.trades
                      .slice()
                      .reverse()
                      .slice(0, SHOWN_TRADES)
                      .map((tr, i) => (
                        <tr key={i}>
                          <td className="qt-sym">
                            <span className="wl-symbol">
                              {tr.dir === 'long' ? '▲' : '▼'} {tr.entryId || tr.dir}
                            </span>
                            <span className="qt-name">{tradeDay(tr.entryTime * 1000)}</span>
                          </td>
                          <td className="num">{formatPrice(tr.entryPrice)}</td>
                          <td className="num">
                            {tr.exitPrice === null ? t('stratOpen') : formatPrice(tr.exitPrice)}
                            {tr.exitId && <span className="strat-exit-id">{tr.exitId}</span>}
                          </td>
                          <td
                            className={
                              'num' + (tr.profit === null ? '' : tr.profit >= 0 ? ' up' : ' down')
                            }
                          >
                            {tr.profit === null ? '—' : money(tr.profit)}
                          </td>
                        </tr>
                      ))}
                  </tbody>
                </table>
              </div>
              {report.trades.length > SHOWN_TRADES && (
                <div className="wl-hint small">
                  {t('lastOf')
                    .replace('{n}', String(SHOWN_TRADES))
                    .replace('{m}', String(report.trades.length))}
                </div>
              )}
            </div>
          )}
        </>
      )}
    </div>
  )
}

export default StrategyPanel
