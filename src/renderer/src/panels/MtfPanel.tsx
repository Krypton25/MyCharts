import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import RefreshButton from '../components/RefreshButton'
import InfoDot from '../components/InfoDot'
import { t, type TextKey } from '../i18n'
import { formatClock } from '../lib/format'
import { timeframeLabel } from '../lib/timeframes'
import { symbolLabel } from '../lib/symbolLabel'
import { usePref } from '../lib/usePref'
import {
  MTF_CHOICES,
  MTF_MAX_TFS,
  analyzeTf,
  sanitizeMtfPrefs,
  sortTfs,
  summarize,
  tfRole,
  tfWeight,
  type GroupVerdict,
  type MtfPrefs,
  type MtfSection,
  type MtfSummary,
  type TfAnalysis,
  type TfRole,
  type TrendSettings
} from '../../../shared/mtf'
import type { Candle, Timeframe } from '../../../shared/types'
import MtfDetails from './MtfDetails'
import {
  ADX_KEY,
  arrowGlyph,
  biasClass,
  biasKey,
  divText,
  FIB_TYPE_KEY,
  fmtPct,
  nsKey,
  REGIME_KEY,
  ROLE_KEY
} from './mtfFormat'
import type { PanelProps } from './registry'
import { useVisibleInterval } from '../lib/visibility'
import { errorText } from '../../../shared/values'

const REFRESH_MS = 60_000

interface TfLoad {
  candles: Candle[] | null
  error: string | null // load error
}

interface TfResult {
  analysis: TfAnalysis | null
  error: string | null // load error, or too few bars
}

// Side pane "Multi-timeframe technical analysis": the same readings on several timeframes of the chart's symbol,
// short ones for timing, 4h for direction, D / W for the dominant context
function MtfPanel({ providerId, symbol }: PanelProps): React.JSX.Element {
  const [rawPrefs, setRawPrefs] = usePref<unknown>('mtfPanel', null)
  const prefs = useMemo(() => sanitizeMtfPrefs(rawPrefs), [rawPrefs])
  const setPrefs = useCallback((p: MtfPrefs) => setRawPrefs(p), [setRawPrefs])
  const [loaded, setLoaded] = useState<Partial<Record<Timeframe, TfLoad>>>({})
  const [busy, setBusy] = useState(false)
  const [asOf, setAsOf] = useState<number | null>(null)
  const [editing, setEditing] = useState(false)
  const requestRef = useRef(0)
  const tfKey = prefs.timeframes.join(',')

  const load = useCallback(async (): Promise<void> => {
    const id = ++requestRef.current
    setBusy(true)
    const tfs = tfKey.split(',') as Timeframe[]
    const entries = await Promise.all(
      tfs.map(async (tf): Promise<[Timeframe, TfLoad]> => {
        try {
          const res = await window.api.getCandles({ providerId, symbol, timeframe: tf })
          return [
            tf,
            res.ok ? { candles: res.candles, error: null } : { candles: null, error: res.error }
          ]
        } catch (e) {
          return [tf, { candles: null, error: errorText(e) }]
        }
      })
    )
    if (id !== requestRef.current) return // a newer request (symbol or timeframes changed) wins
    setLoaded(Object.fromEntries(entries))
    setAsOf(Date.now())
    setBusy(false)
  }, [providerId, symbol, tfKey])

  useEffect(() => {
    setLoaded({})
    const requests = requestRef // a counter, not a DOM node: reading it in the cleanup is what we want
    return () => {
      requests.current++ // drops the answer of a request still running
    }
  }, [load])
  useVisibleInterval(load, REFRESH_MS)

  // Computed apart from the load: a change of the trend settings recomputes without asking the source again
  const results = useMemo(
    () =>
      Object.fromEntries(
        Object.entries(loaded).map(([tf, l]): [string, TfResult] => {
          if (!l?.candles) return [tf, { analysis: null, error: l?.error ?? null }]
          const analysis = analyzeTf(tf as Timeframe, l.candles, prefs.trend)
          return [tf, { analysis, error: analysis ? null : t('mtfTooFewBars') }]
        })
      ) as Partial<Record<Timeframe, TfResult>>,
    [loaded, prefs.trend]
  )
  const analyses = useMemo(
    () =>
      prefs.timeframes.map((tf) => results[tf]?.analysis).filter((a): a is TfAnalysis => a != null),
    [prefs.timeframes, results]
  )
  const summary = useMemo(() => summarize(analyses), [analyses])
  // why a timeframe is empty, one line per reason (the source does not answer, too few bars...)
  const failures = useMemo(() => {
    const errorOf = (tf: Timeframe): string | null => results[tf]?.error ?? null
    const reasons = [...new Set(prefs.timeframes.map(errorOf))].filter((e) => e !== null)
    return reasons.map((e): [string, Timeframe[]] => [
      e,
      prefs.timeframes.filter((tf) => errorOf(tf) === e)
    ])
  }, [prefs.timeframes, results])

  const toggleSection = (s: MtfSection): void =>
    setPrefs({
      ...prefs,
      open: prefs.open.includes(s) ? prefs.open.filter((x) => x !== s) : [...prefs.open, s]
    })
  const setTrend = (trend: TrendSettings): void => setPrefs({ ...prefs, trend })
  const setTimeframes = (tfs: Timeframe[]): void =>
    setPrefs({ ...prefs, timeframes: sortTfs(tfs).slice(0, MTF_MAX_TFS) })

  return (
    <div className="mtf">
      <div className="mtf-head">
        <span className="mtf-symbol" title={symbol}>
          {symbolLabel(providerId, symbol)}
        </span>
        {asOf !== null && <span className="mtf-asof">{formatClock(asOf)}</span>}
        <button
          className={'pill' + (editing ? ' on' : '')}
          title={t('mtfEditTfsTip')}
          onClick={() => setEditing(!editing)}
        >
          {t('mtfTimeframes')}
        </button>
        <RefreshButton busy={busy} onClick={() => void load()} />
      </div>
      {editing && <TfEditor value={prefs.timeframes} onChange={setTimeframes} />}

      {failures.map(([error, tfs]) => (
        <div className="ds-warn" key={error}>
          {tfList(tfs)}: {error}
        </div>
      ))}
      <Tiles summary={summary} />
      <SetupLine summary={summary} />
      <Matrix tfs={prefs.timeframes} results={results} busy={busy} />
      <MtfDetails
        analyses={analyses}
        summary={summary}
        open={prefs.open}
        onToggle={toggleSection}
        trendSettings={prefs.trend}
        onTrendSettings={setTrend}
      />
    </div>
  )
}

function TfEditor({
  value,
  onChange
}: {
  value: Timeframe[]
  onChange: (tfs: Timeframe[]) => void
}): React.JSX.Element {
  return (
    <div className="mtf-tfs">
      {MTF_CHOICES.map((tf) => {
        const on = value.includes(tf)
        const full = !on && value.length >= MTF_MAX_TFS
        return (
          <button
            key={tf}
            className={'pill' + (on ? ' on' : '')}
            disabled={full || (on && value.length === 1)}
            title={t(ROLE_KEY[tfRole(tf)])}
            onClick={() => onChange(on ? value.filter((x) => x !== tf) : [...value, tf])}
          >
            {timeframeLabel(tf)}
          </button>
        )
      })}
    </div>
  )
}

// --- Tiles -------------------------------------------------------------------------------------------------------

function verdictText(g: GroupVerdict | null): string {
  return g ? t(biasKey(g.bias)) : '—'
}

function Tile({
  label,
  tip,
  value,
  cls,
  sub,
  score
}: {
  label: string
  tip: string
  value: string
  cls: string
  sub: string
  score?: number
}): React.JSX.Element {
  return (
    <div className={'mtf-tile ' + cls} title={tip}>
      <div className="mtf-tile-label">{label}</div>
      <div className="mtf-tile-value">{value}</div>
      <div className="mtf-tile-sub">{sub}</div>
      {score !== undefined && (
        <div className="mtf-tile-sub">{`${t('mtfScore')} ${score > 0 ? '+' : ''}${score}`}</div>
      )}
    </div>
  )
}

const tfList = (tfs: readonly Timeframe[]): string => tfs.map(timeframeLabel).join(' · ')

function Tiles({ summary }: { summary: MtfSummary }): React.JSX.Element {
  const { short, higher, bullish, bearish, total, divergences } = summary
  const align = bullish >= bearish ? bullish : bearish
  const alignBias = bullish > bearish ? 1 : bearish > bullish ? -1 : 0
  const divBias = divergences.reduce((s, d) => s + d.div.bias, 0)
  return (
    <div className="mtf-tiles">
      <Tile
        label={t('mtfTileShort')}
        tip={t('mtfTileShortTip')}
        value={verdictText(short)}
        cls={biasClass(short?.bias ?? 0)}
        sub={short ? tfList(short.tfs) : t('mtfNoShortTf')}
        score={short?.score}
      />
      <Tile
        label={t('mtfTileHigher')}
        tip={t('mtfTileHigherTip')}
        value={verdictText(higher)}
        cls={biasClass(higher?.bias ?? 0)}
        sub={higher ? tfList(higher.tfs) : t('mtfNoHigherTf')}
        score={higher?.score}
      />
      <Tile
        label={t('mtfTileAlign')}
        tip={t('mtfTileAlignTip')}
        value={total > 0 ? `${align}/${total}` : '—'}
        cls={biasClass(alignBias)}
        sub={
          total > 0
            ? alignBias === 0
              ? `${bullish} ${t('mtfBull')} · ${bearish} ${t('mtfBear')}`
              : t(alignBias === 1 ? 'mtfTfBullish' : 'mtfTfBearish')
            : ''
        }
      />
      <Tile
        label={t('mtfTileDiv')}
        tip={t('mtfTileDivTip')}
        value={String(divergences.length)}
        cls={divergences.length === 0 ? 'neutral' : biasClass(Math.sign(divBias) as -1 | 0 | 1)}
        sub={
          divergences.length === 0
            ? t('mtfNoDiv')
            : divergences
                .map((d) => `${timeframeLabel(d.tf)} ${d.div.bias === 1 ? '+' : '−'}`)
                .join(' · ')
        }
      />
    </div>
  )
}

const SETUP_KEY: Record<MtfSummary['setup'], TextKey> = {
  alignedBull: 'mtfSetupAlignedBull',
  alignedBear: 'mtfSetupAlignedBear',
  pullbackInUptrend: 'mtfSetupPullback',
  bounceInDowntrend: 'mtfSetupBounce',
  mixed: 'mtfSetupMixed'
}

function SetupLine({ summary }: { summary: MtfSummary }): React.JSX.Element | null {
  if (summary.total === 0) return null
  const cls =
    summary.setup === 'alignedBull'
      ? 'bull'
      : summary.setup === 'alignedBear'
        ? 'bear'
        : summary.setup === 'mixed'
          ? 'neutral'
          : 'warn'
  return (
    <div className={'mtf-setup ' + cls}>
      <span>{t(SETUP_KEY[summary.setup])}</span>
      <InfoDot text={t('mtfSetupTip')} align="right" />
    </div>
  )
}

// --- Matrix ------------------------------------------------------------------------------------------------------

interface Cell {
  text: string
  cls: string
  tip: string
}

const NONE: Cell = { text: '—', cls: 'none', tip: '' }

const sign = (n: number): string => (n > 0 ? '+' : n < 0 ? '−' : '0')

function trendCell(a: TfAnalysis): Cell {
  const tr = a.trend
  return {
    text: t(biasKey(tr.bias)),
    cls: 'chip ' + biasClass(tr.bias),
    tip: [
      `${t('mtfMaVote')}: ${t(biasKey(tr.maVote))} (${tr.ups} ↗ · ${tr.downs} ↘ · ${tr.flats} →)`,
      `${t('mtfCloseVsRma')}: ${fmtPct(tr.distRmaPct)} (${tr.distRmaAtr.toFixed(1)} ATR)`,
      t('mtfTrendRule')
    ].join('\n')
  }
}

function rsiCell(a: TfAnalysis): Cell {
  const r = a.rsi
  if (!r) return NONE
  const div = r.divergence ? ' ◆' : ''
  return {
    text: `${r.value.toFixed(0)} ${arrowGlyph(r.arrow)}${div}`,
    cls:
      (r.value > 55 ? 'bull' : r.value < 45 ? 'bear' : 'neutral') +
      (r.divergence ? ' div' + (r.divergence.bias === 1 ? '-bull' : '-bear') : ''),
    tip: [
      `RSI 14: ${r.value.toFixed(1)}`,
      `${t('mtfRsiEma')}: ${r.ema9.toFixed(1)} (${t(r.aboveEma ? 'mtfAbove' : 'mtfBelow')})`,
      r.divergence
        ? `${t('mtfDivergence')}: ${divText(r.divergence.kind, r.divergence.bias, r.divergence.age)}`
        : ''
    ]
      .filter(Boolean)
      .join('\n')
  }
}

function macdCell(a: TfAnalysis): Cell {
  const m = a.macd
  if (!m) return NONE
  return {
    text: `${sign(m.macd)} ${arrowGlyph(m.histArrow)}`,
    cls: m.macd > 0 ? 'bull' : m.macd < 0 ? 'bear' : 'neutral',
    tip: [
      `MACD 12/26/9: ${m.macd > 0 ? t('mtfAboveZero') : t('mtfBelowZero')}`,
      `${t('mtfHistogram')}: ${t(m.histArrow === 1 ? 'mtfRising' : m.histArrow === -1 ? 'mtfFalling' : 'mtfFlat')}`
    ].join('\n')
  }
}

function adxCell(a: TfAnalysis): Cell {
  const d = a.adx
  if (!d) return NONE
  return {
    text: `${d.adx.toFixed(0)} ${arrowGlyph(d.arrow)}`,
    cls:
      d.state === 'bull'
        ? 'bull'
        : d.state === 'bear'
          ? 'bear'
          : d.state === 'absent'
            ? 'none'
            : 'neutral',
    tip: `${t(ADX_KEY[d.state])}\n+DI ${d.plusDi.toFixed(1)} · −DI ${d.minusDi.toFixed(1)}`
  }
}

function structureCell(a: TfAnalysis): Cell {
  const f = a.structure.fib
  if (!f) return NONE
  const short = f.type === 'retracement' ? 'R' : f.type === 'extension' ? 'E' : 'X'
  // A retracement of an up leg is a pullback (neutral to weak); an extension carries the leg on
  const bias =
    f.type === 'extension'
      ? f.dir === 'up'
        ? 1
        : -1
      : f.type === 'reversal'
        ? f.dir === 'up'
          ? -1
          : 1
        : 0
  return {
    text: `${f.dir === 'up' ? '↑' : '↓'} ${f.level} ${short}`,
    cls: biasClass(bias as -1 | 0 | 1),
    tip: `${t(f.dir === 'up' ? 'mtfLegUp' : 'mtfLegDown')} · ${t(FIB_TYPE_KEY[f.type])} ${f.ratio.toFixed(3)}\n${t('mtfStructTip')}`
  }
}

function atrCell(a: TfAnalysis): Cell {
  const v = a.volatility
  if (!v) return NONE
  const flag = v.nsState < 0 ? ' OB' : v.nsState > 0 ? ' OS' : ''
  return {
    text: `${v.atrPct.toFixed(v.atrPct < 1 ? 2 : 1)}%${flag}`,
    cls:
      (v.nsState < 0
        ? 'bear'
        : v.nsState > 0
          ? 'bull'
          : v.regime === 'extreme' || v.regime === 'elevated'
            ? 'warn'
            : 'neutral') + (Math.abs(v.nsState) === 2 ? ' strong' : ''),
    tip: [
      `ATR% 14: ${v.atrPct.toFixed(2)}% · ${t('mtfPercentile')} ${v.percentile.toFixed(0)} · z ${v.zScore.toFixed(1)}`,
      t(REGIME_KEY[v.regime]),
      `${t('mtfNsBg')}: ${t(nsKey(v.nsState))}`
    ].join('\n')
  }
}

function squeezeCell(a: TfAnalysis): Cell {
  const s = a.squeeze
  if (!s) return NONE
  const momBias = s.momentum > 0 ? 'bull' : 'bear'
  if (s.on)
    return {
      text: `${t('mtfSqzOn')} ${s.bars}`,
      cls: 'chip warn',
      tip: `${t('mtfSqzOnTip')} (${s.bars} ${t('mtfBars')})\n${t('mtfMomentum')}: ${sign(s.momentum)} ${arrowGlyph(s.momArrow)}`
    }
  if (s.fired !== null)
    return {
      text: `${t('mtfSqzFired')} ${arrowGlyph(s.momentum > 0 ? 1 : -1)}`,
      cls: 'chip ' + momBias,
      tip: `${t('mtfSqzFiredTip')} (${s.fired} ${t('mtfBarsAgo')})\n${t('mtfMomentum')}: ${sign(s.momentum)} ${arrowGlyph(s.momArrow)}`
    }
  return {
    text: `${t('mtfSqzOff')} ${arrowGlyph(s.momArrow)}`,
    cls: momBias,
    tip: `${t('mtfSqzOffTip')}\n${t('mtfMomentum')}: ${sign(s.momentum)} ${arrowGlyph(s.momArrow)}`
  }
}

function volumeCell(a: TfAnalysis): Cell {
  const v = a.volume
  if (!v) return { ...NONE, tip: t('mtfNoVolume') }
  return {
    text: `${v.rel.toFixed(1)}× ${arrowGlyph(v.trend)}`,
    cls:
      (v.upShare > 55 ? 'bull' : v.upShare < 45 ? 'bear' : 'neutral') +
      (v.rel >= 2 ? ' strong' : ''),
    tip: [
      `${t('mtfRelVol')}: ${v.rel.toFixed(2)}×`,
      `${t('mtfVolTrend')}: ${t(v.trend === 1 ? 'mtfRising' : v.trend === -1 ? 'mtfFalling' : 'mtfFlat')}`,
      `${t('mtfUpVolume')}: ${v.upShare.toFixed(0)}%`
    ].join('\n')
  }
}

const ROWS: { key: TextKey; tip: TextKey; cell: (a: TfAnalysis) => Cell }[] = [
  { key: 'mtfRowTrend', tip: 'mtfRowTrendTip', cell: trendCell },
  { key: 'mtfRowRsi', tip: 'mtfRowRsiTip', cell: rsiCell },
  { key: 'mtfRowMacd', tip: 'mtfRowMacdTip', cell: macdCell },
  { key: 'mtfRowAdx', tip: 'mtfRowAdxTip', cell: adxCell },
  { key: 'mtfRowStructure', tip: 'mtfRowStructureTip', cell: structureCell },
  { key: 'mtfRowAtr', tip: 'mtfRowAtrTip', cell: atrCell },
  { key: 'mtfRowSqueeze', tip: 'mtfRowSqueezeTip', cell: squeezeCell },
  { key: 'mtfRowVolume', tip: 'mtfRowVolumeTip', cell: volumeCell }
]

// Consecutive timeframes of the same role share one header band
function roleBands(tfs: Timeframe[]): { role: TfRole; span: number }[] {
  return tfs.reduce<{ role: TfRole; span: number }[]>((out, tf) => {
    const role = tfRole(tf)
    const prev = out[out.length - 1]
    return prev && prev.role === role
      ? [...out.slice(0, -1), { role, span: prev.span + 1 }]
      : [...out, { role, span: 1 }]
  }, [])
}

function Matrix({
  tfs,
  results,
  busy
}: {
  tfs: Timeframe[]
  results: Partial<Record<Timeframe, TfResult>>
  busy: boolean
}): React.JSX.Element {
  return (
    <div className="mtf-matrix-wrap h-scroll">
      <table className="mtf-matrix">
        <thead>
          <tr className="mtf-roles">
            <th />
            {roleBands(tfs).map((b, i) => (
              <th key={i} colSpan={b.span} className={'role-' + b.role} title={t(ROLE_KEY[b.role])}>
                {t(
                  b.role === 'timing'
                    ? 'mtfRoleTiming'
                    : b.role === 'direction'
                      ? 'mtfRoleDirection'
                      : 'mtfRoleContext'
                )}
              </th>
            ))}
          </tr>
          <tr>
            <th />
            {tfs.map((tf) => {
              const err = results[tf]?.error
              return (
                <th
                  key={tf}
                  className={'mtf-tf role-' + tfRole(tf) + (err ? ' err' : '')}
                  title={err ?? `${t(ROLE_KEY[tfRole(tf)])}\n${t('mtfWeight')} ×${tfWeight(tf)}`}
                >
                  {timeframeLabel(tf)}
                </th>
              )
            })}
          </tr>
        </thead>
        <tbody>
          {ROWS.map((row) => (
            <tr key={row.key}>
              <th title={t(row.tip)}>{t(row.key)}</th>
              {tfs.map((tf) => {
                const a = results[tf]?.analysis
                const c = a ? row.cell(a) : NONE
                return (
                  <td key={tf} className={'role-' + tfRole(tf)} title={c.tip}>
                    <span className={'mtf-val ' + c.cls}>{a || !busy ? c.text : '…'}</span>
                  </td>
                )
              })}
            </tr>
          ))}
          <tr className="mtf-score-row">
            <th title={t('mtfRowScoreTip')}>{t('mtfRowScore')}</th>
            {tfs.map((tf) => {
              const a = results[tf]?.analysis
              return (
                <td key={tf} className={'role-' + tfRole(tf)} title={t('mtfRowScoreTip')}>
                  {a ? <ScoreBar score={a.score} /> : <span className="mtf-val none">—</span>}
                </td>
              )
            })}
          </tr>
        </tbody>
      </table>
    </div>
  )
}

function ScoreBar({ score }: { score: number }): React.JSX.Element {
  const cls = score >= 20 ? 'bull' : score <= -20 ? 'bear' : 'neutral'
  const w = Math.min(50, Math.abs(score) / 2)
  return (
    <span className={'mtf-score ' + cls}>
      <span className="mtf-score-track">
        <span
          className="mtf-score-fill"
          style={
            score >= 0 ? { left: '50%', width: `${w}%` } : { left: `${50 - w}%`, width: `${w}%` }
          }
        />
      </span>
      <span className="mtf-score-num">
        {score > 0 ? '+' : ''}
        {score}
      </span>
    </span>
  )
}

export default MtfPanel
