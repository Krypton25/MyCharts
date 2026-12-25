import { useMemo, useState } from 'react'
import { t } from '../i18n'
import { MONTHS, MONTHS_LONG, pctText } from '../lib/seasonality'
import {
  centerOf,
  columnStats,
  measureOf,
  yearTable,
  type Center,
  type Measure,
  type Period
} from '../../../shared/seasonality'
import { columnDetail, periodDetail, useDetail } from './seasonalityDetail'
import { CenterChoice, Choice, Count } from './SeasonalityParts'

// Monthly returns (or volatilities): one row per year, the average or median of each month on top. A click on a cell
// opens its details.

const LATEST = 15 // years shown before "Show every year"

// Colour strength: full at the 85th percentile of the values shown, so one extreme month does not wash out the others
function strengthOf(values: number[]): (v: number) => number {
  const s = values.map(Math.abs).sort((a, b) => a - b)
  const full = s[Math.floor((s.length - 1) * 0.85)] || 1
  return (v) => Math.round(12 + 58 * Math.min(1, Math.abs(v) / full))
}
const HUE = { up: '#26a69a', down: '#ef5350', volatility: 'var(--accent)' }

function MonthlyTable({
  months,
  keep,
  center,
  measure,
  onCenter,
  onMeasure
}: {
  months: Period[]
  keep: (year: number) => boolean
  center: Center
  measure: Measure
  onCenter: (c: Center) => void
  onMeasure: (m: Measure) => void
}): React.JSX.Element {
  const [all, setAll] = useState(false)
  const { open, card } = useDetail()
  const rows = useMemo(() => yearTable(months, 12, keep), [months, keep])
  const stats = useMemo(() => MONTHS.map((_, i) => columnStats(rows, i, measure)), [rows, measure])
  const strength = useMemo(
    () =>
      strengthOf(
        rows.flatMap((r) =>
          r.cells.flatMap((p) => {
            const v = p ? measureOf(p, measure) : null
            return v === null ? [] : [v]
          })
        )
      ),
    [rows, measure]
  )
  const shown = all ? rows : rows.slice(-LATEST)
  const fill = (v: number): string => {
    const hue = measure === 'volatility' ? HUE.volatility : v > 0 ? HUE.up : v < 0 ? HUE.down : ''
    return hue && `color-mix(in srgb, ${hue} ${strength(v)}%, transparent)`
  }
  const signed = measure === 'returns'
  return (
    <section className="sea-sec">
      <div className="sea-title">
        <h4>
          {t('seaMonthly')} {t(signed ? 'seaReturns' : 'seaVolatility').toLowerCase()}{' '}
          <small>{t('seaPctUnit')}</small>
        </h4>
        <Choice
          value={measure}
          options={[
            { id: 'returns', label: t('seaReturns') },
            { id: 'volatility', label: t('seaVolatility') }
          ]}
          onChange={onMeasure}
        />
        <CenterChoice value={center} onChange={onCenter} />
      </div>
      {rows.length === 0 ? (
        <div className="hb-note">{t('seaNoYear')}</div>
      ) : (
        <div className="sea-wide">
          <table className="sea-heat">
            <thead>
              <tr>
                <th>{t('seaYear')}</th>
                {MONTHS.map((m) => (
                  <th key={m}>{m}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              <tr className="sea-avg">
                <th>{t(center === 'median' ? 'seaMed' : 'seaAvg')}</th>
                {stats.map((s, i) => (
                  <td key={i}>
                    {s && (
                      <button
                        title={t('seaClickTip')}
                        onClick={(e) => {
                          const d = columnDetail(MONTHS_LONG[i], rows, i)
                          if (d) open(e, d)
                        }}
                      >
                        {pctText(centerOf(s, center), signed, true)}
                        <Count n={s.n} />
                      </button>
                    )}
                  </td>
                ))}
              </tr>
              {shown.map((r) => (
                <tr key={r.year}>
                  <th>{r.year}</th>
                  {r.cells.map((p, i) => {
                    const v = p && measureOf(p, measure)
                    return (
                      <td key={i}>
                        {p && v !== null && (
                          <button
                            className={
                              (p.partial ? 'partial' : '') +
                              (p.partial === 'current' ? ' current' : '')
                            }
                            style={{ background: fill(v) }}
                            title={p.partial ? t(`seaPart_${p.partial}`) : t('seaClickTip')}
                            onClick={(e) => open(e, periodDetail(`${MONTHS_LONG[i]} ${r.year}`, p))}
                          >
                            {pctText(v, signed, true)}
                          </button>
                        )}
                      </td>
                    )
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {rows.length > LATEST && (
        <button className="sea-more" onClick={() => setAll(!all)}>
          {t(all ? 'seaFewerYears' : 'seaAllYears')} ({rows.length})
        </button>
      )}
      {card}
    </section>
  )
}

export default MonthlyTable
