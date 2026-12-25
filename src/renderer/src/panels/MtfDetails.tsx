import type { ReactNode } from 'react'
import InfoDot from '../components/InfoDot'
import { t, type TextKey } from '../i18n'
import { formatPrice } from '../lib/format'
import { timeframeLabel } from '../lib/timeframes'
import { FIB_LEVELS, type FibPosition } from '../../../shared/swings'
import type {
  MtfSection,
  MtfSummary,
  SrLevel,
  TfAnalysis,
  TrendSettings
} from '../../../shared/mtf'
import { TrendDashboard } from './MtfTrend'
import {
  ADX_KEY,
  arrowGlyph,
  biasClass,
  divText,
  FIB_TYPE_KEY,
  fmtPct,
  nsKey,
  REGIME_KEY,
  trendWord
} from './mtfFormat'

// Unfoldable sections under the matrix of the multi-timeframe panel: one table per family of readings

interface Col {
  head: string
  tip?: string
  cell: (a: TfAnalysis) => ReactNode
}

function Val({
  cls,
  children,
  tip
}: {
  cls?: string
  children: ReactNode
  tip?: string
}): React.JSX.Element {
  return (
    <span className={'mtf-val ' + (cls ?? '')} title={tip}>
      {children}
    </span>
  )
}

const dash = <Val cls="none">—</Val>

function Table({ analyses, cols }: { analyses: TfAnalysis[]; cols: Col[] }): React.JSX.Element {
  return (
    <div className="h-scroll">
      <table className="mtf-detail">
        <thead>
          <tr>
            <th />
            {cols.map((c) => (
              <th key={c.head} title={c.tip}>
                {c.head}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {analyses.map((a) => (
            <tr key={a.tf} className={'role-' + a.role}>
              <th>{timeframeLabel(a.tf)}</th>
              {cols.map((c) => (
                <td key={c.head}>{c.cell(a)}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

const RSI_COLS: Col[] = [
  {
    head: 'RSI 14',
    cell: (a) =>
      a.rsi ? (
        <Val cls={a.rsi.value > 70 ? 'bear strong' : a.rsi.value < 30 ? 'bull strong' : ''}>
          {a.rsi.value.toFixed(1)} {arrowGlyph(a.rsi.arrow)}
        </Val>
      ) : (
        dash
      )
  },
  {
    head: t('mtfColRsiEma'),
    tip: t('mtfColRsiEmaTip'),
    cell: (a) =>
      a.rsi ? (
        <Val cls={a.rsi.aboveEma ? 'bull' : 'bear'} tip={`EMA 9 = ${a.rsi.ema9.toFixed(1)}`}>
          {t(a.rsi.aboveEma ? 'mtfAbove' : 'mtfBelow')}
        </Val>
      ) : (
        dash
      )
  },
  {
    head: t('mtfColBias50'),
    cell: (a) =>
      a.rsi ? (
        <Val cls={a.rsi.value >= 50 ? 'bull' : 'bear'}>
          {t(a.rsi.value >= 50 ? 'mtfBullish' : 'mtfBearish')}
        </Val>
      ) : (
        dash
      )
  },
  {
    head: t('mtfDivergence'),
    tip: t('mtfColDivTip'),
    cell: (a) =>
      a.rsi?.divergence ? (
        <Val cls={'chip ' + biasClass(a.rsi.divergence.bias)}>
          {divText(a.rsi.divergence.kind, a.rsi.divergence.bias, a.rsi.divergence.age)}
        </Val>
      ) : (
        dash
      )
  }
]

const MACD_COLS: Col[] = [
  {
    head: 'MACD',
    tip: t('mtfColMacdTip'),
    cell: (a) =>
      a.macd ? (
        <Val
          cls={a.macd.macd > 0 ? 'bull' : 'bear'}
          tip={`MACD ${formatPrice(a.macd.macd)} · signal ${formatPrice(a.macd.signal)}`}
        >
          {t(a.macd.macd > 0 ? 'mtfAboveZero' : 'mtfBelowZero')}
        </Val>
      ) : (
        dash
      )
  },
  {
    head: t('mtfHistogram'),
    cell: (a) =>
      a.macd ? (
        <Val cls={a.macd.hist > 0 ? 'bull' : 'bear'}>
          {a.macd.hist > 0 ? '+' : '−'} {arrowGlyph(a.macd.histArrow)}{' '}
          {t(trendWord(a.macd.histArrow))}
        </Val>
      ) : (
        dash
      )
  },
  {
    head: t('mtfColZeroCross'),
    tip: t('mtfColZeroCrossTip'),
    cell: (a) =>
      a.macd && a.macd.crossAge !== null ? (
        <Val cls={biasClass(a.macd.crossDir) + (a.macd.crossAge <= 3 ? ' chip' : '')}>
          {t(a.macd.crossDir === 1 ? 'mtfCrossUp' : 'mtfCrossDown')}, {a.macd.crossAge}{' '}
          {t('mtfBarsAgo')}
        </Val>
      ) : (
        dash
      )
  }
]

const ADX_COLS: Col[] = [
  {
    head: 'ADX 14',
    cell: (a) =>
      a.adx ? (
        <Val cls={a.adx.adx >= 25 ? 'strong' : ''}>
          {a.adx.adx.toFixed(1)} {arrowGlyph(a.adx.arrow)}
        </Val>
      ) : (
        dash
      )
  },
  { head: '+DI', cell: (a) => (a.adx ? <Val cls="bull">{a.adx.plusDi.toFixed(1)}</Val> : dash) },
  { head: '−DI', cell: (a) => (a.adx ? <Val cls="bear">{a.adx.minusDi.toFixed(1)}</Val> : dash) },
  {
    head: t('mtfColState'),
    tip: t('mtfColAdxStateTip'),
    cell: (a) =>
      a.adx ? (
        <Val
          cls={
            'chip ' +
            (a.adx.state === 'bull'
              ? 'bull'
              : a.adx.state === 'bear'
                ? 'bear'
                : a.adx.state === 'weak'
                  ? 'neutral'
                  : 'none')
          }
        >
          {t(ADX_KEY[a.adx.state])}
        </Val>
      ) : (
        dash
      )
  }
]

const ATR_COLS: Col[] = [
  {
    head: 'ATR%',
    cell: (a) => (a.volatility ? <Val>{a.volatility.atrPct.toFixed(2)}%</Val> : dash)
  },
  {
    head: t('mtfPercentile'),
    tip: t('mtfColPercentileTip'),
    cell: (a) =>
      a.volatility ? (
        <Val cls={a.volatility.percentile >= 80 ? 'warn' : ''}>
          {a.volatility.percentile.toFixed(0)}
        </Val>
      ) : (
        dash
      )
  },
  {
    head: 'z',
    tip: t('mtfColZTip'),
    cell: (a) => (a.volatility ? <Val>{a.volatility.zScore.toFixed(1)}</Val> : dash)
  },
  {
    head: t('mtfColRegime'),
    cell: (a) =>
      a.volatility ? (
        <Val
          cls={
            a.volatility.regime === 'extreme'
              ? 'chip warn strong'
              : a.volatility.regime === 'elevated'
                ? 'warn'
                : a.volatility.regime === 'compressed'
                  ? 'accent'
                  : ''
          }
        >
          {t(REGIME_KEY[a.volatility.regime])}
        </Val>
      ) : (
        dash
      )
  },
  {
    head: t('mtfNsBg'),
    tip: t('mtfNsBgTip'),
    cell: (a) =>
      a.volatility ? (
        <Val
          cls={
            a.volatility.nsState === 0
              ? 'none'
              : 'chip ' +
                (a.volatility.nsState < 0 ? 'bear' : 'bull') +
                (Math.abs(a.volatility.nsState) === 2 ? ' strong' : '')
          }
        >
          {t(nsKey(a.volatility.nsState))}
        </Val>
      ) : (
        dash
      )
  }
]

const SQUEEZE_COLS: Col[] = [
  {
    head: t('mtfColState'),
    cell: (a) =>
      a.squeeze ? (
        <Val cls={a.squeeze.on ? 'chip warn' : a.squeeze.fired !== null ? 'chip accent' : 'none'}>
          {t(a.squeeze.on ? 'mtfSqzOn' : a.squeeze.fired !== null ? 'mtfSqzFired' : 'mtfSqzOff')}
        </Val>
      ) : (
        dash
      )
  },
  {
    head: t('mtfBars'),
    tip: t('mtfColSqzBarsTip'),
    cell: (a) =>
      a.squeeze ? (
        <Val>
          {a.squeeze.fired !== null ? `${a.squeeze.fired} ${t('mtfBarsAgo')}` : a.squeeze.bars}
        </Val>
      ) : (
        dash
      )
  },
  {
    head: t('mtfMomentum'),
    tip: t('mtfColMomTip'),
    cell: (a) =>
      a.squeeze ? (
        <Val cls={a.squeeze.momentum > 0 ? 'bull' : 'bear'}>
          {a.squeeze.momentum > 0 ? '+' : '−'} {arrowGlyph(a.squeeze.momArrow)}{' '}
          {t(trendWord(a.squeeze.momArrow))}
        </Val>
      ) : (
        dash
      )
  }
]

const VOLUME_COLS: Col[] = [
  {
    head: t('mtfRelVol'),
    tip: t('mtfColRelVolTip'),
    cell: (a) =>
      a.volume ? (
        <Val
          cls={
            a.volume.rel >= 2
              ? 'accent strong'
              : a.volume.rel >= 1.3
                ? 'accent'
                : a.volume.rel < 0.6
                  ? 'none'
                  : ''
          }
        >
          {a.volume.rel.toFixed(2)}×
        </Val>
      ) : (
        dash
      )
  },
  {
    head: t('mtfVolTrend'),
    tip: t('mtfColVolTrendTip'),
    cell: (a) =>
      a.volume ? (
        <Val>
          {arrowGlyph(a.volume.trend)} {t(trendWord(a.volume.trend))}
        </Val>
      ) : (
        dash
      )
  },
  {
    head: t('mtfUpVolume'),
    tip: t('mtfColUpVolTip'),
    cell: (a) => (a.volume ? <UpDownBar share={a.volume.upShare} /> : dash)
  }
]

function UpDownBar({ share }: { share: number }): React.JSX.Element {
  return (
    <span className="mtf-updown" title={`${share.toFixed(0)}% / ${(100 - share).toFixed(0)}%`}>
      <span className="up" style={{ width: `${share}%` }} />
      <span className="mtf-updown-num">{share.toFixed(0)}%</span>
    </span>
  )
}

// --- Market structure -------------------------------------------------------------------------------------------

// Ruler of the latest leg: 0 = its start, 1 = its end, fib retracements as ticks, golden pocket shaded, the close
// as a marker (clamped to the ends with an arrow when far outside)
function FibRuler({ fib }: { fib: FibPosition }): React.JSX.Element {
  const lo = -0.4
  const hi = 1.7
  const x = (p: number): number => 4 + ((Math.min(hi, Math.max(lo, p)) - lo) / (hi - lo)) * 192
  const pos = fib.type === 'extension' ? fib.ratio : 1 - fib.ratio // in leg units from its start
  const cls = fib.dir === 'up' ? 'bull' : 'bear'
  return (
    <svg className="mtf-ruler" viewBox="0 0 200 22" preserveAspectRatio="none">
      <rect
        x={x(1 - 0.618)}
        y={6}
        width={x(1 - 0.5) - x(1 - 0.618)}
        height={10}
        className="pocket"
      />
      <line x1={x(0)} x2={x(1)} y1={11} y2={11} className={'leg ' + cls} />
      {FIB_LEVELS.map((l) => (
        <line
          key={l}
          x1={x(1 - l)}
          x2={x(1 - l)}
          y1={l === 0 || l === 1 ? 4 : 7}
          y2={l === 0 || l === 1 ? 18 : 15}
          className="tick"
        />
      ))}
      <line x1={x(1.618)} x2={x(1.618)} y1={8} y2={14} className="tick ext" />
      <line x1={x(1.272)} x2={x(1.272)} y1={8} y2={14} className="tick ext" />
      <path d={`M ${x(pos)} 4 l -4 -4 h 8 z`} className="marker" transform="translate(0 4)" />
      <line x1={x(pos)} x2={x(pos)} y1={8} y2={20} className="marker-line" />
    </svg>
  )
}

function StructureSection({
  analyses,
  summary
}: {
  analyses: TfAnalysis[]
  summary: MtfSummary
}): React.JSX.Element {
  return (
    <>
      <div className="h-scroll">
        <table className="mtf-detail mtf-fib">
          <thead>
            <tr>
              <th />
              <th title={t('mtfColLegTip')}>{t('mtfColLeg')}</th>
              <th title={t('mtfColFibTip')}>{t('mtfColFib')}</th>
              <th className="mtf-ruler-head" title={t('mtfRulerTip')}>
                {t('mtfColRuler')}
              </th>
            </tr>
          </thead>
          <tbody>
            {analyses.map((a) => {
              const f = a.structure.fib
              return (
                <tr key={a.tf} className={'role-' + a.role}>
                  <th>{timeframeLabel(a.tf)}</th>
                  <td>
                    {f ? (
                      <Val
                        cls={f.dir === 'up' ? 'bull' : 'bear'}
                        tip={`${formatPrice(f.from.price)} → ${formatPrice(f.to.price)}`}
                      >
                        {f.dir === 'up' ? '↑' : '↓'} {formatPrice(f.from.price)} →{' '}
                        {formatPrice(f.to.price)}
                      </Val>
                    ) : (
                      dash
                    )}
                  </td>
                  <td>
                    {f ? (
                      <Val tip={`${t(FIB_TYPE_KEY[f.type])} ${f.ratio.toFixed(3)}`}>
                        {t(FIB_TYPE_KEY[f.type])} {f.level} · {formatPrice(f.levelPrice)}
                      </Val>
                    ) : (
                      dash
                    )}
                  </td>
                  <td className="mtf-ruler-cell">{f ? <FibRuler fib={f} /> : dash}</td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
      <div className="mtf-sr">
        <SrList
          title={t('mtfResistances')}
          levels={[...summary.levels.resistances].reverse()}
          cls="bear"
        />
        <SrList title={t('mtfSupports')} levels={summary.levels.supports} cls="bull" />
      </div>
    </>
  )
}

function SrList({
  title,
  levels,
  cls
}: {
  title: string
  levels: SrLevel[]
  cls: string
}): React.JSX.Element {
  return (
    <div className="mtf-sr-list">
      <div className="mtf-sr-title">{title}</div>
      {levels.length === 0 && <div className="mtf-val none">—</div>}
      {levels.map((l) => (
        <div
          key={`${l.price}-${l.tf}`}
          className="mtf-sr-row"
          title={t(l.source === 'rma14' ? 'mtfSrRmaTip' : 'mtfSrSwingTip')}
        >
          <span className={'mtf-val ' + cls}>{formatPrice(l.price)}</span>
          <span className="mtf-sr-dist">{fmtPct(l.distPct)}</span>
          <span className="mtf-sr-src">
            {l.source === 'rma14' ? 'RMA14' : t('mtfSwing')} {timeframeLabel(l.tf)}
          </span>
          <span className="mtf-dots" title={`${t('mtfStrength')} ${l.strength}/3`}>
            {[1, 2, 3].map((i) => (
              <span key={i} className={i <= l.strength ? 'on' : ''} />
            ))}
          </span>
        </div>
      ))}
    </div>
  )
}

// --- Sections ------------------------------------------------------------------------------------------------

const SECTIONS: { id: MtfSection; title: TextKey; tip: TextKey }[] = [
  { id: 'trend', title: 'mtfSecTrend', tip: 'mtfSecTrendTip' },
  { id: 'rsi', title: 'mtfSecRsi', tip: 'mtfSecRsiTip' },
  { id: 'macd', title: 'mtfSecMacd', tip: 'mtfSecMacdTip' },
  { id: 'adx', title: 'mtfSecAdx', tip: 'mtfSecAdxTip' },
  { id: 'structure', title: 'mtfSecStructure', tip: 'mtfSecStructureTip' },
  { id: 'atr', title: 'mtfSecAtr', tip: 'mtfSecAtrTip' },
  { id: 'squeeze', title: 'mtfSecSqueeze', tip: 'mtfSecSqueezeTip' },
  { id: 'volume', title: 'mtfSecVolume', tip: 'mtfSecVolumeTip' }
]

const COLS: Record<Exclude<MtfSection, 'structure' | 'trend'>, Col[]> = {
  rsi: RSI_COLS,
  macd: MACD_COLS,
  adx: ADX_COLS,
  atr: ATR_COLS,
  squeeze: SQUEEZE_COLS,
  volume: VOLUME_COLS
}

function MtfDetails({
  analyses,
  summary,
  open,
  onToggle,
  trendSettings,
  onTrendSettings
}: {
  analyses: TfAnalysis[]
  summary: MtfSummary
  open: MtfSection[]
  onToggle: (s: MtfSection) => void
  trendSettings: TrendSettings
  onTrendSettings: (s: TrendSettings) => void
}): React.JSX.Element {
  return (
    <div className="mtf-sections">
      {SECTIONS.map((s) => {
        const isOpen = open.includes(s.id)
        return (
          <section key={s.id} className={'mtf-section' + (isOpen ? ' open' : '')}>
            <div className="mtf-section-head">
              <button
                className="mtf-section-toggle"
                aria-expanded={isOpen}
                onClick={() => onToggle(s.id)}
              >
                <span className="mtf-caret">{isOpen ? '▾' : '▸'}</span>
                {t(s.title)}
              </button>
              <InfoDot text={t(s.tip)} align="right" />
            </div>
            {isOpen &&
              (analyses.length === 0 ? (
                <div className="mtf-val none">—</div>
              ) : s.id === 'trend' ? (
                <TrendDashboard
                  analyses={analyses}
                  settings={trendSettings}
                  onSettings={onTrendSettings}
                />
              ) : s.id === 'structure' ? (
                <StructureSection analyses={analyses} summary={summary} />
              ) : (
                <Table analyses={analyses} cols={COLS[s.id]} />
              ))}
          </section>
        )
      })}
    </div>
  )
}

export default MtfDetails
