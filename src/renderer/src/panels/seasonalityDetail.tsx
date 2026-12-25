import { useCallback, useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { t } from '../i18n'
import { formatPrice, formatTime } from '../lib/format'
import { FEW, pct, toneOf } from '../lib/seasonality'
import { useDismiss } from '../lib/useDismiss'
import { useKeepInView } from '../lib/useKeepInView'
import { columnStats, type Period, type Stats, type YearRow } from '../../../shared/seasonality'

// Details of a cell of the Seasonality tab: the card a click opens, and what it says of a period or of a list of returns

export interface Detail {
  title: string
  rows: [string, string, string?][] // label, value, class of the value
  note?: string
}

// The card opened by a click on a cell, under it. It is fixed to the screen: a scroll closes it.
export function useDetail(): {
  open: (e: React.MouseEvent<HTMLElement>, d: Detail) => void
  card: React.JSX.Element | null
} {
  const [shown, setShown] = useState<{ d: Detail; left: number; top: number } | null>(null)
  const ref = useRef<HTMLDivElement>(null)
  const close = useCallback(() => setShown(null), [])
  useKeepInView(ref, shown !== null)
  useDismiss(ref, shown !== null, close)
  useEffect(() => {
    if (!shown) return
    window.addEventListener('scroll', close, true)
    window.addEventListener('resize', close)
    return () => {
      window.removeEventListener('scroll', close, true)
      window.removeEventListener('resize', close)
    }
  }, [shown, close])
  const open = useCallback((e: React.MouseEvent<HTMLElement>, d: Detail): void => {
    const r = e.currentTarget.getBoundingClientRect()
    setShown({ d, left: r.left, top: r.bottom + 4 })
  }, [])
  const card = shown
    ? createPortal(
        <div
          ref={ref}
          className="info-pop sea-pop"
          role="dialog"
          style={{ left: shown.left, top: shown.top }}
        >
          <b>{shown.d.title}</b>
          <dl>
            {shown.d.rows.map(([label, value, cls]) => (
              <div key={label}>
                <dt>{label}</dt>
                <dd className={cls}>{value}</dd>
              </div>
            ))}
          </dl>
          {shown.d.note && <p>{shown.d.note}</p>}
        </div>,
        document.body
      )
    : null
  return { open, card }
}

export const periodDetail = (title: string, p: Period): Detail => ({
  title,
  rows: [
    [t('seaReturn'), pct(p.ret), toneOf(p.ret)],
    [t('seaVolatility'), pct(p.vol, false)],
    [t('seaRange'), `${pct(p.low / p.base - 1)} / ${pct(p.high / p.base - 1)}`],
    [t('seaPrices'), `${formatPrice(p.base)} → ${formatPrice(p.close)}`],
    [t('seaBestDay'), pct(p.best), toneOf(p.best)],
    [t('seaWorstDay'), pct(p.worst), toneOf(p.worst)],
    [t('seaDays'), `${p.days} (${formatTime(p.from, false)} – ${formatTime(p.to, false)})`]
  ],
  note: p.partial ? t(`seaPart_${p.partial}`) : undefined
})

const share = (s: Stats): string =>
  `${s.up} ${t('seaOf')} ${s.n} (${Math.round((s.up / s.n) * 100)}%)`

// The statistics of a list of returns; volatility: the same periods' volatilities, when they are known
export const statsDetail = (
  title: string,
  s: Stats,
  more: { best?: string; worst?: string; volatility?: Stats | null } = {}
): Detail => ({
  title,
  rows: [
    [t('seaPositive'), share(s)],
    [t('seaAverage'), pct(s.mean), toneOf(s.mean)],
    [t('seaMedian'), pct(s.median), toneOf(s.median)],
    [t('seaSigma'), pct(s.sd, false)],
    ...(s.sd === null
      ? []
      : [
          [t('seaSigmaRange'), `${pct(s.mean - s.sd)} … ${pct(s.mean + s.sd)}`] as [string, string]
        ]),
    [t('seaBest'), `${pct(s.max)}${more.best ? ` (${more.best})` : ''}`, toneOf(s.max)],
    [t('seaWorst'), `${pct(s.min)}${more.worst ? ` (${more.worst})` : ''}`, toneOf(s.min)],
    [t('seaAvgUp'), pct(s.avgUp), toneOf(s.avgUp)],
    [t('seaAvgDown'), pct(s.avgDown), toneOf(s.avgDown)],
    ...(more.volatility
      ? [
          [
            t('seaVolatility'),
            `${t('seaAvg')} ${pct(more.volatility.mean, false)} · ${t('seaMed')} ${pct(more.volatility.median, false)}`
          ] as [string, string]
        ]
      : [])
  ],
  note: s.n < FEW ? t('seaFew') : undefined
})

// Same, for a column of a table: with the years of its best and worst periods
export function columnDetail(
  name: string,
  rows: readonly YearRow[],
  column: number
): Detail | null {
  const s = columnStats(rows, column, 'returns')
  if (!s) return null
  const yearWith = (ret: number): string | undefined =>
    rows
      .find((r) => r.cells[column]?.partial === null && r.cells[column]?.ret === ret)
      ?.year.toString()
  return statsDetail(name, s, {
    best: yearWith(s.max),
    worst: yearWith(s.min),
    volatility: columnStats(rows, column, 'volatility')
  })
}
