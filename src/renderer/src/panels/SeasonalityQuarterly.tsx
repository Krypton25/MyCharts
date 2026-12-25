import { useMemo, useState } from 'react'
import { t } from '../i18n'
import { MONTHS, pct, toneOf } from '../lib/seasonality'
import {
  centerOf,
  columnStats,
  periodsOf,
  yearTable,
  type Center,
  type Period,
  type YearRow
} from '../../../shared/seasonality'
import type { Candle } from '../../../shared/types'
import { columnDetail, periodDetail, useDetail } from './seasonalityDetail'
import { CenterChoice, Count } from './SeasonalityParts'

// Quarterly performance: one row per year, its four quarters and the whole year, the average or median at the bottom

const LATEST = 10 // years shown before "Show every year"
const ANNUAL = 4 // column of the whole year
const COLUMNS = [0, 1, 2, 3].map((q) => ({
  name: `Q${q + 1}`,
  sub: `${MONTHS[q * 3]}–${MONTHS[q * 3 + 2]}`
}))

function QuarterlyTable({
  bars,
  today,
  keep,
  center,
  onCenter
}: {
  bars: Candle[]
  today: number
  keep: (year: number) => boolean
  center: Center
  onCenter: (c: Center) => void
}): React.JSX.Element | null {
  const [all, setAll] = useState(false)
  const { open, card } = useDetail()
  const rows = useMemo<YearRow[]>(() => {
    const quarters = periodsOf(bars, 'quarter', today)
    const years = periodsOf(bars, 'year', today).map((p) => ({ ...p, index: ANNUAL }))
    return yearTable([...quarters, ...years], ANNUAL + 1, keep)
  }, [bars, today, keep])
  if (rows.length === 0) return null
  const columns = [...COLUMNS, { name: t('seaAnnual'), sub: '' }]
  const nameOf = (i: number, year?: number): string =>
    i === ANNUAL ? String(year ?? t('seaAnnual')) : `Q${i + 1}${year ? ` ${year}` : ''}`
  const tag = (p: Period): string =>
    p.partial === null ? '' : t(p.partial === 'current' ? 'seaToDate' : 'seaPartialTag')
  return (
    <section className="sea-sec">
      <div className="sea-title">
        <h4>{t('seaQuarterly')}</h4>
        <CenterChoice value={center} onChange={onCenter} />
      </div>
      <table className="hb-table sea-table">
        <thead>
          <tr>
            <th className="hb-left">{t('seaYear')}</th>
            {columns.map((c) => (
              <th key={c.name}>
                {c.name}
                <small>{c.sub}</small>
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {(all ? rows : rows.slice(-LATEST)).map((r) => (
            <tr key={r.year}>
              <td className="hb-left">{r.year}</td>
              {r.cells.map((p, i) => (
                <td key={i}>
                  {p && (
                    <button
                      className={'sea-value ' + toneOf(p.ret)}
                      title={p.partial ? t(`seaPart_${p.partial}`) : t('seaClickTip')}
                      onClick={(e) => open(e, periodDetail(nameOf(i, r.year), p))}
                    >
                      {pct(p.ret)}
                      {p.partial && <small>{tag(p)}</small>}
                    </button>
                  )}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
        <tfoot>
          <tr>
            <td className="hb-left">
              {t(center === 'median' ? 'seaMed' : 'seaAvg')}
              <small>
                {rows[0].year}–{rows[rows.length - 1].year}
              </small>
            </td>
            {columns.map((c, i) => {
              const s = columnStats(rows, i, 'returns')
              return (
                <td key={c.name}>
                  {s && (
                    <button
                      className={'sea-value ' + toneOf(centerOf(s, center))}
                      title={t('seaClickTip')}
                      onClick={(e) => {
                        const d = columnDetail(nameOf(i), rows, i)
                        if (d) open(e, d)
                      }}
                    >
                      {pct(centerOf(s, center))}
                      <Count n={s.n} />
                    </button>
                  )}
                </td>
              )
            })}
          </tr>
        </tfoot>
      </table>
      {rows.length > LATEST && (
        <button className="sea-more" onClick={() => setAll(!all)}>
          {t(all ? 'seaFewerYears' : 'seaAllYears')} ({rows.length})
        </button>
      )}
      {card}
    </section>
  )
}

export default QuarterlyTable
