import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import InfoDot from '../components/InfoDot'
import SizeWarning, { SkippedWarning } from '../components/SizeWarning'
import { t, type TextKey } from '../i18n'
import { parsePineInputs } from '../lib/pineInputs'
import { displayInputTitle } from '../../../shared/pineTitles'
import { hiddenLines, settingsOfLines } from '../../../shared/scriptLines'
import { symbolLabel } from '../lib/symbolLabel'
import { timeframeLabel } from '../lib/timeframes'
import { formatDay, formatPercent } from '../lib/format'
import NumberInput from '../components/NumberInput'
import Tile from '../components/Tile'
import type { IndicatorsApi } from '../lib/useIndicatorManager'
import {
  MAX_OPT_CELLS,
  OPT_METRICS,
  axisValues,
  defaultStep,
  lowerIsBetter,
  sameTarget,
  type OptAxis,
  type OptCell,
  type OptCondField,
  type OptMetric,
  type OptTarget
} from '../../../shared/optimize'
import {
  MAX_PYRAMIDING,
  eventHasSpan,
  isLineEvent,
  groupsOf,
  type RuleCondition,
  type RuleGroupId,
  type RuleSet
} from '../../../shared/ruleStrategy'
import { measureHasLength } from '../../../shared/screener'
import type { InputValue } from '../../../shared/indicators'
import { ruleSizes, sizeRisk } from '../../../shared/orderSize'
import type { StrategySettings } from '../../../shared/strategy'
import type { Timeframe } from '../../../shared/types'

// A setting that can be optimized, with its current value and a sensible range
interface Candidate {
  target: OptTarget
  label: string // group · name: axis titles and the summary
  group: string // the condition it belongs to (a heading of the list), or the strategy's inputs
  name: string // the setting alone
  short?: string // the condition it belongs to, said in the closed list too: "Exit long #1"
  value: number
  int: boolean
  min: number
  max: number
}

const GROUP_KEY: Record<RuleGroupId, TextKey> = {
  enterLong: 'ruleEnterLong',
  exitLong: 'ruleExitLong',
  enterShort: 'ruleEnterShort',
  exitShort: 'ruleExitShort'
}
const FIELD_KEY: Record<OptCondField, TextKey> = {
  lookback: 'optFieldLookback',
  value: 'optFieldValue',
  length: 'optFieldLength',
  span: 'optFieldSpan'
}
const METRIC_KEY: Record<OptMetric, TextKey> = {
  netProfitPct: 'stratNet',
  profitFactor: 'stratProfitFactor',
  sharpe: 'stratSharpe',
  winRate: 'stratWinRate',
  maxDrawdownPct: 'stratDrawdown',
  trades: 'stratTrades'
}

// What each figure means, in one sentence (tooltips of the tiles and of the colour choice)
const METRIC_HELP: Record<OptMetric, TextKey> = {
  netProfitPct: 'optHelpNet',
  profitFactor: 'optHelpPf',
  sharpe: 'optHelpSharpe',
  winRate: 'optHelpWin',
  maxDrawdownPct: 'optHelpDd',
  trades: 'optHelpTrades'
}

// Net profit of a square against a reference, in percentage points
const signedPct = (v: number): string => formatPercent(v, 1)
const gapText = (d: number): string => `${d >= 0 ? '+' : ''}${d.toFixed(1)} pts`

// A range around a value: 1 .. 5 × the value for a length, ± for a level
function rangeOf(
  value: number,
  int: boolean,
  min?: number,
  max?: number
): { min: number; max: number } {
  const lo = min ?? (int ? 1 : value >= 0 ? 0 : value * 2)
  const hi =
    max ??
    (int ? Math.max(10, Math.round(Math.abs(value) * 5)) : value === 0 ? 100 : Math.abs(value) * 3)
  // a price of 0.00001 is not searched up to 0.01
  return { min: lo, max: Math.max(lo + (int ? 1 : Math.abs(value) / 100 || 0.01), hi) }
}

const numInputs = (
  code: string
): {
  title: string // the key of the setting: "Length #3"
  name: string // as the settings window says it: "MA 3 · Length"
  value: number
  int: boolean
  min?: number
  max?: number
}[] =>
  parsePineInputs(code)
    .filter(
      (i) => (i.kind === 'int' || i.kind === 'float') && !i.options && typeof i.defval === 'number'
    )
    .map((i) => ({
      title: i.title,
      name: [i.group?.replace(/\s*\(.*$/, ''), displayInputTitle(i.title, i.group)]
        .filter(Boolean)
        .join(' · '),
      value: i.defval as number,
      int: i.kind === 'int',
      min: i.min,
      max: i.max
    }))

const SCRIPT_COMPARES = new Set<string>(['>', '<', 'crossUp', 'crossDown'])
// The lines of a script that a condition reads
const linesOf = (c: RuleCondition): string[] =>
  c.kind === 'priceVs' && c.ref === 'line'
    ? [c.plot]
    : c.kind === 'script' && (SCRIPT_COMPARES.has(c.op) || c.op === 'value')
      ? [c.plot, ...(c.vs === 'plot' && c.op !== 'value' ? [c.plot2] : [])]
      : []

function condName(c: RuleCondition): string {
  if (c.kind === 'script') return c.name || c.scriptId
  if (c.kind === 'priceVs') return t(isLineEvent(c.event) ? 'ruleKindSlope' : 'ruleKindPriceVs')
  if (c.kind === 'price') return t('ruleKindPrice')
  return c.measure
}

// Every number of the strategy a grid axis may change
function candidatesOf(
  code: string,
  rules: RuleSet | null,
  scriptCode: (id: string) => string | undefined,
  pineInputs: Record<string, InputValue>
): Candidate[] {
  if (!rules)
    return numInputs(code).map((i) => {
      const cur =
        typeof pineInputs[i.title] === 'number' ? (pineInputs[i.title] as number) : i.value
      return {
        target: { kind: 'input', name: i.title },
        label: i.name,
        group: t('optGroupPine'),
        name: i.name,
        value: cur,
        int: i.int,
        ...rangeOf(i.value, i.int, i.min, i.max)
      }
    })
  // the pyramiding: 1 (one trade at a time) to the most
  const out: Candidate[] = [
    {
      target: { kind: 'pyramiding' },
      label: t('optPyramiding'),
      group: t('rulePyramiding'),
      name: t('optPyramiding'),
      value: rules.pyramiding,
      int: true,
      min: 1,
      max: MAX_PYRAMIDING
    }
  ]
  // the trade plan's distances and prices
  const risk = rules.risk
  const riskAxis = (
    field: 'stop' | 'target' | 'step' | 'volatility',
    index: number,
    name: string,
    value: number,
    pct: boolean
  ): void => {
    out.push({
      target: { kind: 'risk', field, index },
      label: `${t('riskPlan')} · ${name}`,
      group: t('riskPlan'),
      name,
      value,
      int: false,
      // a distance: half to twice it; a price: 20 % around it
      ...(pct
        ? { min: Math.max(0.5, value / 2), max: Math.max(1, value * 2) }
        : { min: value * 0.8, max: Math.max(value * 1.2, value + 0.01) })
    })
  }
  if (risk.stop.on) riskAxis('stop', 0, t('riskStop'), risk.stop.value, risk.stop.mode !== 'price')
  if (risk.targets.on)
    risk.targets.levels.forEach((l, k) => {
      // a swing target's number is a rank, not a distance
      if (l.mode !== 'swing')
        riskAxis('target', k, t('riskTargetN').replace('{n}', String(k + 1)), l.pct, true)
    })
  if (risk.scaleIn.on)
    risk.scaleIn.steps.forEach((st, k) => {
      if (st.trigger !== 'rules')
        riskAxis(
          'step',
          k,
          t('riskPartN').replace('{n}', String(k + 2)),
          st.value,
          st.trigger !== 'price'
        )
    })
  if (risk.volatility.on)
    riskAxis('volatility', 0, t('riskVolTarget'), risk.volatility.target, true)
  for (const g of groupsOf(rules.side)) {
    rules.groups[g].conditions.forEach((c, index) => {
      const short = `${t(GROUP_KEY[g])} #${index + 1}`
      const head = `${short} · ${condName(c)}${linesOf(c).length > 0 ? ` (${linesOf(c).join(' × ')})` : ''}`
      const field = (
        f: OptCondField,
        value: number,
        int: boolean,
        min?: number,
        max?: number
      ): void => {
        out.push({
          target: { kind: 'cond', group: g, index, field: f },
          label: `${head} · ${t(FIELD_KEY[f])}`,
          group: head,
          name: t(FIELD_KEY[f]),
          short,
          value,
          int,
          ...rangeOf(value, int, min, max)
        })
      }
      // the settings of the script the condition reads
      const sid =
        c.kind === 'script' || (c.kind === 'priceVs' && c.ref === 'line') ? c.scriptId : ''
      const src = sid ? scriptCode(sid) : undefined
      const useful = src ? settingsOfLines(src, linesOf(c)) : null // the other ones change nothing
      if (src)
        for (const i of numInputs(src)) {
          if (useful && !useful.has(i.title)) continue
          const own = (c as { inputs?: Record<string, InputValue> }).inputs?.[i.title]
          const cur = typeof own === 'number' ? own : i.value
          out.push({
            target: { kind: 'condInput', group: g, index, name: i.title },
            label: `${head} · ${i.name}`,
            group: head,
            name: i.name,
            short,
            value: cur,
            int: i.int,
            ...rangeOf(i.value, i.int, i.min, i.max)
          })
        }
      if (c.kind === 'script' && c.vs === 'level') field('value', c.value, false)
      if (c.kind === 'priceVs' && c.ref !== 'line') field('value', c.value, c.ref !== 'level')
      if (c.kind === 'priceVs' && eventHasSpan(c.event)) field('span', c.span, true, 1, 100)
      if (c.kind === 'price') field('value', c.value, false)
      if (c.kind === 'measure') {
        if (measureHasLength(c.measure)) field('length', c.length, true, 2, 200)
        field('value', c.value, false)
      }
      if ('lookback' in c && typeof c.lookback === 'number')
        field('lookback', c.lookback, true, 1, 50)
    })
  }
  return out
}

// The conditions that read a line their script hides: never true, whatever the values tried
const deadConditions = (
  rules: RuleSet | null,
  scriptCode: (id: string) => string | undefined
): string[] =>
  (rules ? groupsOf(rules.side) : []).flatMap((g) =>
    (rules as RuleSet).groups[g].conditions.flatMap((c, i) => {
      const lines = linesOf(c)
      const src = lines.length > 0 && 'scriptId' in c ? scriptCode(c.scriptId) : undefined
      return hiddenLines(src ?? '', 'inputs' in c ? c.inputs : undefined, lines).map((h) =>
        t('optLineOff')
          .replace('{cond}', `${t(GROUP_KEY[g])} #${i + 1}`)
          .replace('{line}', h.line)
      )
    })
  )

const axisOf = (c: Candidate): OptAxis => ({
  target: c.target,
  label: c.label,
  from: c.min,
  to: c.max,
  step: defaultStep(c.min, c.max, c.int),
  int: c.int
})

// a date of the backtest; '—' when the answer has none (an older main process, a run stopped before any bar)
const dayOf = (sec: number | undefined): string =>
  typeof sec === 'number' && Number.isFinite(sec) && sec > 0 ? formatDay(sec * 1000) : '—'
// colour of a score from -1 (worst, red) through 0 (neutral) to 1 (best, green)
const colorAt = (s: number): string =>
  `color-mix(in srgb, ${s >= 0 ? 'var(--opt-up)' : 'var(--opt-down)'} ${Math.round(15 + Math.abs(s) * 75)}%, var(--bg-panel))`
// ends of the colour legend: the worst and the best value of the grid (net profit: symmetric around zero)
function metricLegend(m: OptMetric, lo: number, hi: number, end: 'low' | 'high'): string {
  const span = Math.max(Math.abs(lo), Math.abs(hi))
  const show = (v: number): string =>
    metricText(
      {
        x: 0,
        y: null,
        netProfitPct: v,
        totalPct: v,
        maxDrawdownPct: v,
        winRate: v,
        profitFactor: v,
        sharpe: v,
        trades: Math.round(v),
        skipped: 0
      },
      m
    )
  if (m === 'netProfitPct') return show(end === 'low' ? -span : span)
  const worst = lowerIsBetter(m) ? hi : lo
  const bestV = lowerIsBetter(m) ? lo : hi
  return show(end === 'low' ? worst : bestV)
}
const fmt = (v: number | null, digits = 2): string => (v === null ? '—' : v.toFixed(digits))
const metricValue = (c: OptCell, m: OptMetric): number | null => (c.error ? null : c[m])
const metricText = (c: OptCell, m: OptMetric): string => {
  const v = metricValue(c, m)
  if (v === null) return '—'
  if (m === 'netProfitPct') return `${v >= 0 ? '+' : ''}${v.toFixed(1)}%`
  if (m === 'maxDrawdownPct' || m === 'winRate') return `${v.toFixed(1)}%`
  if (m === 'trades') return String(v)
  return v.toFixed(2)
}

interface Props {
  providerId: string
  symbol: string
  timeframe: Timeframe
  code: string
  rules: RuleSet | null
  scripts: Record<string, string> // code of the scripts the rules name
  pineInputs: Record<string, InputValue>
  settings: StrategySettings
  indicators: IndicatorsApi | null
  onApply: (axes: OptAxis[], values: number[]) => void // write a cell's values in the strategy and backtest it
}

// Second tab of the Strategy tester: one or two settings take every value of a range, each combination is
// backtested and the grid shows which ones did best.
function StrategyOptimize({
  providerId,
  symbol,
  timeframe,
  code,
  rules,
  scripts,
  pineInputs,
  settings,
  indicators,
  onApply
}: Props): React.JSX.Element {
  const scriptCode = useCallback(
    (id: string) => scripts[id] ?? indicators?.scripts.find((s) => s.id === id)?.code,
    [scripts, indicators]
  )
  const candidates = useMemo(
    () => candidatesOf(code, rules, scriptCode, pineInputs),
    [code, rules, scriptCode, pineInputs]
  )
  const dead = useMemo(() => deadConditions(rules, scriptCode), [rules, scriptCode])
  const [axes, setAxes] = useState<OptAxis[]>([])
  const [metric, setMetric] = useState<OptMetric>('netProfitPct')
  const [cells, setCells] = useState<OptCell[]>([])
  const [progress, setProgress] = useState<{ done: number; total: number } | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  // what the grid on screen tested: shown above it in plain words
  const [summary, setSummary] = useState<{
    ticker: string
    from: number
    to: number
    bars: number
    hold: number | null
    stopped: boolean
    tested: number
  } | null>(null)
  const [picked, setPicked] = useState<OptCell | null>(null)
  const [ran, setRan] = useState<OptAxis[]>([]) // the axes of the grid on screen
  const [ranNow, setRanNow] = useState<number[]>([]) // the strategy's own values of those settings at the run
  const aliveRef = useRef(true)
  const runningRef = useRef(false)

  useEffect(() => {
    aliveRef.current = true
    const off = window.api.onOptimizeProgress((p) => {
      if (!aliveRef.current || !runningRef.current) return // the last ones may come after the answer
      setProgress({ done: p.done, total: p.total })
      setCells((cur) => [...cur, ...p.cells])
    })
    return () => {
      aliveRef.current = false
      off()
      void window.api.stopOptimize()
    }
  }, [])

  // axes of another strategy no longer exist: keep only the ones still there
  useEffect(() => {
    setAxes((cur) => cur.filter((a) => candidates.some((c) => sameTarget(c.target, a.target))))
  }, [candidates])

  const setAxis = (k: number, targetJson: string): void => {
    const c = candidates.find((x) => JSON.stringify(x.target) === targetJson)
    setAxes((cur) => {
      if (!c) return cur.slice(0, k)
      const next = [...cur]
      next[k] = axisOf(c)
      return next.slice(0, 2)
    })
  }
  const candidateOf = (tg: OptTarget): Candidate | undefined =>
    candidates.find((c) => sameTarget(c.target, tg))
  const patchAxis = (k: number, patch: Partial<OptAxis>): void =>
    setAxes((cur) => cur.map((a, i) => (i === k ? { ...a, ...patch } : a)))

  const xs = axes[0] ? axisValues(axes[0]) : []
  const ys = axes[1] ? axisValues(axes[1]) : []
  const total = xs.length * Math.max(1, ys.length)

  // the most trades at once the grid tries, when the strategy's own number raises no warning (the panel shows that one)
  const adds = axes.find((a) => a.target.kind === 'pyramiding')
  const addsRisk =
    rules && adds && !sizeRisk(settings, ruleSizes(rules), null)
      ? sizeRisk(settings, { ...ruleSizes(rules), entries: Math.max(1, ...axisValues(adds)) }, null)
      : null

  const run = async (): Promise<void> => {
    if (axes.length === 0 || total > MAX_OPT_CELLS) return
    runningRef.current = true
    setBusy(true)
    setError(null)
    setSummary(null)
    setCells([])
    setPicked(null)
    setRan(axes)
    setRanNow(axes.map((a) => candidateOf(a.target)?.value ?? NaN))
    setProgress({ done: 0, total })
    const res = await window.api.optimizeStrategy(
      rules
        ? { providerId, symbol, timeframe, code: '', rules, scripts, settings, axes }
        : { providerId, symbol, timeframe, code, inputs: pineInputs, settings, axes }
    )
    runningRef.current = false
    if (!aliveRef.current) return
    setBusy(false)
    if (!res.ok) {
      setError(res.error)
      return
    }
    setCells(res.cells) // the full list (the progress may have skipped none, but this one is the reference)
    setSummary({
      ticker: `${symbolLabel(providerId, symbol)} · ${timeframeLabel(timeframe)}`,
      from: res.from,
      to: res.to,
      bars: res.bars,
      hold: res.buyHoldPct,
      stopped: res.stopped,
      tested: res.cells.length
    })
  }

  // grid on screen: x columns, y rows (one row with a single axis), the best cell by the chosen figure
  const gx = ran[0] ? axisValues(ran[0]) : []
  const gy = ran[1] ? axisValues(ran[1]) : [null]
  const byKey = useMemo(() => new Map(cells.map((c) => [`${c.x}|${c.y}`, c])), [cells])
  const scored = cells.filter((c) => metricValue(c, metric) !== null && c.trades > 0)
  const vals = scored.map((c) => metricValue(c, metric) as number)
  const lo = vals.length ? Math.min(...vals) : 0
  const hi = vals.length ? Math.max(...vals) : 0
  const best = scored.reduce<OptCell | null>((b, c) => {
    if (!b) return c
    const v = metricValue(c, metric) as number
    const bv = metricValue(b, metric) as number
    return lowerIsBetter(metric) ? (v < bv ? c : b) : v > bv ? c : b
  }, null)

  // the square of the strategy as it is (when its values are on the grid): the reference to beat
  const current = byKey.get(`${ranNow[0]}|${ran[1] ? ranNow[1] : null}`) ?? null
  const groups = [...new Set(candidates.map((c) => c.group))]

  const colorOf = (c: OptCell | undefined): string => {
    if (!c) return 'transparent'
    const v = metricValue(c, metric)
    if (v === null || c.trades === 0) return 'var(--bg)'
    // net profit: red below zero, green above; the other figures: from the worst (red) to the best (green)
    let s: number
    if (metric === 'netProfitPct') {
      const span = Math.max(Math.abs(lo), Math.abs(hi)) || 1
      s = v / span
    } else {
      const k = hi === lo ? 1 : (v - lo) / (hi - lo)
      s = (lowerIsBetter(metric) ? 1 - k : k) * 2 - 1
    }
    return colorAt(s)
  }

  // the settings tried change nothing: often those of a line the condition does not read
  const flat =
    !busy &&
    cells.length > 1 &&
    cells.every(
      (c) =>
        !c.error &&
        c.trades === cells[0].trades &&
        c.netProfitPct === cells[0].netProfitPct &&
        c.maxDrawdownPct === cells[0].maxDrawdownPct
    )

  const cellTip = (c: OptCell): string =>
    c.error
      ? c.error
      : [
          `${ran[0]?.label}: ${c.x}`,
          ...(c.y !== null && ran[1] ? [`${ran[1].label}: ${c.y}`] : []),
          ...OPT_METRICS.map((m) => `${t(METRIC_KEY[m])}: ${metricText(c, m)}`)
        ].join('\n')

  const axisRow = (k: number): React.JSX.Element => {
    const a = axes[k]
    const taken = axes.filter((_, i) => i !== k).map((x) => JSON.stringify(x.target))
    return (
      <div className="optz-axis" key={k}>
        <span className="oc-label">{t(k === 0 ? 'optAxisX' : 'optAxisY')}</span>
        <select
          className="tf-select"
          value={a ? JSON.stringify(a.target) : ''}
          onChange={(e) => setAxis(k, e.target.value)}
        >
          <option value="">{t(k === 0 ? 'optPick' : 'optNone')}</option>
          {groups.map((g) => (
            <optgroup key={g} label={g}>
              {candidates
                .filter((c) => c.group === g && !taken.includes(JSON.stringify(c.target)))
                .map((c) => (
                  <option key={JSON.stringify(c.target)} value={JSON.stringify(c.target)}>
                    {t('optNowOption')
                      .replace('{name}', c.short ? `${c.short} · ${c.name}` : c.name)
                      .replace('{v}', String(c.value))}
                  </option>
                ))}
            </optgroup>
          ))}
        </select>
        {a && (
          <span className="optz-range">
            <label>
              {t('optFrom')}
              <NumberInput value={a.from} onChange={(from) => patchAxis(k, { from })} />
            </label>
            <label>
              {t('optTo')}
              <NumberInput value={a.to} onChange={(to) => patchAxis(k, { to })} />
            </label>
            <label>
              {t('optStep')}
              <NumberInput
                value={a.step}
                min={a.int ? 1 : 0}
                integer={a.int}
                step={a.int ? 1 : a.step || 1}
                onChange={(step) => patchAxis(k, { step })}
              />
            </label>
            <span className="wl-hint small">
              {t('optValues').replace('{n}', String(axisValues(a).length))}
            </span>
            {(() => {
              const c = candidateOf(a.target)
              return c ? (
                <button
                  type="button"
                  className="pill"
                  title={t('optResetRangeTip')}
                  onClick={() => setAxes((cur) => cur.map((x, i) => (i === k ? axisOf(c) : x)))}
                >
                  ↺
                </button>
              ) : null
            })()}
          </span>
        )}
      </div>
    )
  }

  return (
    <div className="optz">
      <div className="wl-toolbar">
        <span className="wl-hint small">{t('optAbout')}</span>
        <InfoDot text={[t('optTip'), t('optOverfit')]} />
      </div>
      {candidates.length === 0 ? (
        <div className="wl-hint">{t(rules ? 'optNoneRules' : 'optNonePine')}</div>
      ) : (
        <>
          <div className="optz-step">
            <span className="optz-step-n">1</span>
            {t('optStage1')}
            <InfoDot text={[t('optMethod1'), t('optMethod2')]} />
          </div>
          {axisRow(0)}
          {axes[0] && axisRow(1)}
          <SizeWarning risk={addsRisk} />
          {dead.map((text) => (
            <div className="ds-warn" key={text}>
              {text}
            </div>
          ))}
          <div className="optz-step">
            <span className="optz-step-n">2</span>
            {t('optStage2')}
          </div>
          <div className="wl-toolbar">
            {busy ? (
              <button className="pill danger" onClick={() => void window.api.stopOptimize()}>
                {t('optStop')}
              </button>
            ) : (
              <button
                className="pill on"
                disabled={axes.length === 0 || total > MAX_OPT_CELLS}
                onClick={() => void run()}
              >
                {t('optRun').replace('{n}', String(total))}
              </button>
            )}
            <span className="wl-status">
              {symbolLabel(providerId, symbol)} · {timeframeLabel(timeframe)}
            </span>
          </div>
          {total > MAX_OPT_CELLS && (
            <div className="ds-warn">{t('optTooMany').replace('{max}', String(MAX_OPT_CELLS))}</div>
          )}
        </>
      )}
      {progress && busy && (
        <div className="prebuild-bar" title={`${progress.done}/${progress.total}`}>
          <div
            style={{ width: `${progress.total ? (progress.done / progress.total) * 100 : 0}%` }}
          />
        </div>
      )}
      {error && <div className="ds-warn">{error}</div>}
      {summary && ran[0] && (
        <div className="optz-step">
          <span className="optz-step-n">3</span>
          {t('optStage3')}
        </div>
      )}
      {summary && ran[0] && (
        <div className="optz-summary">
          <b>{t('optSumTitle')}</b>
          <div>
            {summary.ticker} · {dayOf(summary.from)} → {dayOf(summary.to)} (
            {t('optSumBars').replace('{n}', String(summary.bars))})
          </div>
          {ran.map((a, k) => (
            <div key={k}>
              {k === 0 ? '→ ' : '↑ '}
              <b>{a.label}</b>:{' '}
              {t('optSumRange')
                .replace('{from}', String(Math.min(a.from, a.to)))
                .replace('{to}', String(Math.max(a.from, a.to)))
                .replace('{step}', String(a.step))
                .replace('{n}', String(axisValues(a).length))}
            </div>
          ))}
          <div>
            {t(ran[1] ? 'optSumCell2' : 'optSumCell1').replace('{n}', String(summary.tested))}
            {summary.stopped ? ` ${t('optStopped')}` : ''}
          </div>
          <div>{t('optSumColor').replace('{metric}', t(METRIC_KEY[metric]))}</div>
          <div>
            {t('optSumHold').replace(
              '{hold}',
              summary.hold === null ? '—' : signedPct(summary.hold)
            )}
          </div>
        </div>
      )}

      {flat && <div className="ds-warn">{t('optFlat')}</div>}
      {ran[0] && cells.length > 0 && (
        <>
          <div className="wl-toolbar">
            <span className="oc-label">{t('optColorBy')}</span>
            <select
              className="tf-select"
              title={t(METRIC_HELP[metric])}
              value={metric}
              onChange={(e) => setMetric(e.target.value as OptMetric)}
            >
              {OPT_METRICS.map((m) => (
                <option key={m} value={m}>
                  {t(METRIC_KEY[m])}
                </option>
              ))}
            </select>
            {best && (
              <button className="pill" title={t('optBestTip')} onClick={() => setPicked(best)}>
                ★ {t('optBest')}: {ran[0].int ? best.x : fmt(best.x)}
                {best.y !== null ? ` × ${ran[1]?.int ? best.y : fmt(best.y)}` : ''} ·{' '}
                {metricText(best, metric)}
              </button>
            )}
          </div>
          {/* axis titles beside their axis: the second setting turned a quarter along the rows, the first under the columns */}
          <div className="optz-chart">
            {ran[1] && <span className="optz-title-y">{ran[1].label}</span>}
            <div className="optz-chart-main">
              <div className="optz-map-wrap">
                <div
                  className="optz-map"
                  style={{ gridTemplateColumns: `auto repeat(${gx.length}, minmax(14px, 1fr))` }}
                >
                  {gy
                    .slice()
                    .reverse()
                    .map((y) => (
                      <div className="optz-row" key={String(y)} style={{ display: 'contents' }}>
                        <span className="optz-ylab">{y === null ? '' : y}</span>
                        {gx.map((x) => {
                          const c = byKey.get(`${x}|${y}`)
                          const isBest = c !== undefined && c === best
                          const isPicked = c !== undefined && c === picked
                          const isNow = c !== undefined && c === current
                          return (
                            <button
                              key={x}
                              className={
                                'optz-cell' +
                                (isBest ? ' best' : '') +
                                (isPicked ? ' picked' : '') +
                                (isNow ? ' now' : '')
                              }
                              style={{ background: colorOf(c) }}
                              title={c ? cellTip(c) : ''}
                              disabled={!c}
                              onClick={() => c && setPicked(c)}
                            >
                              {gx.length <= 12 && c ? metricText(c, metric) : isNow ? '●' : ''}
                            </button>
                          )
                        })}
                      </div>
                    ))}
                  <span />
                  {gx.map((x, i) => (
                    <span className="optz-xlab" key={x}>
                      {gx.length <= 25 || i % Math.ceil(gx.length / 25) === 0 ? x : ''}
                    </span>
                  ))}
                </div>
              </div>
              <span className="optz-title-x">{ran[0].label}</span>
            </div>
          </div>
          <div className="optz-legend">
            <span>{metricLegend(metric, lo, hi, 'low')}</span>
            <span
              className="optz-legend-bar"
              style={{
                background: `linear-gradient(90deg, ${colorAt(-1)}, ${colorAt(0)}, ${colorAt(1)})`
              }}
            />
            <span>{metricLegend(metric, lo, hi, 'high')}</span>
            <span className="optz-legend-keys">
              <i className="optz-key best" /> {t('optKeyBest')}
              {current && (
                <>
                  <i className="optz-key now" /> {t('optKeyNow')}
                </>
              )}
              <i className="optz-key none" /> {t('optKeyNone')}
            </span>
          </div>
          {!busy && ranNow.every(Number.isFinite) && !current && (
            <div className="wl-hint small">
              {t('optNowOff').replace('{v}', ranNow.slice(0, ran.length).join(' × '))}
            </div>
          )}
          {!picked && <div className="wl-hint small">{t('optClickHint')}</div>}
          {picked && !picked.error && (
            <div className="optz-picked">
              <SkippedWarning n={picked.skipped} />
              <div className="oc-grid">
                {OPT_METRICS.map((m) => (
                  <Tile
                    key={m}
                    label={t(METRIC_KEY[m])}
                    tip={t(METRIC_HELP[m])}
                    value={metricText(picked, m)}
                  />
                ))}
                {current && current !== picked && (
                  <Tile
                    label={t('optVsNow')}
                    tip={t('optVsNowTip')}
                    value={gapText(picked.netProfitPct - current.netProfitPct)}
                    tone={picked.netProfitPct - current.netProfitPct}
                  >
                    <span className="oc-label">
                      {t('optVsNowSub').replace('{v}', metricText(current, 'netProfitPct'))}
                    </span>
                  </Tile>
                )}
                {summary && summary.hold !== null && (
                  <Tile
                    label={t('optVsHold')}
                    tip={t('optVsHoldTip')}
                    value={gapText(picked.totalPct - summary.hold)}
                    tone={picked.totalPct - summary.hold}
                  >
                    <span className="oc-label">
                      {t('optVsHoldSub')
                        .replace('{s}', signedPct(picked.totalPct))
                        .replace('{v}', signedPct(summary.hold))}
                    </span>
                  </Tile>
                )}
              </div>
              <div className="wl-toolbar">
                <span className="wl-hint small">
                  {ran[0].label} = {picked.x}
                  {picked.y !== null && ran[1] ? ` · ${ran[1].label} = ${picked.y}` : ''}
                </span>
                <button
                  className="pill on"
                  title={t('optApplyTip')}
                  onClick={() =>
                    onApply(ran, picked.y === null ? [picked.x] : [picked.x, picked.y])
                  }
                >
                  {t('optApply')}
                </button>
              </div>
            </div>
          )}
        </>
      )}
    </div>
  )
}

export default StrategyOptimize
