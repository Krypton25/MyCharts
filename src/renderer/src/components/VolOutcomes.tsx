import { IV_INDEX } from '../../../shared/btcSources'
import { useMemo } from 'react'
import { t } from '../i18n'
import { median } from '../../../shared/stats'
import InfoDot from './InfoDot'
import { useSeries } from '../lib/onchainSeries'

const IDS = ['dvol', 'btc-price']
const DAY = 86400
const HORIZONS = [30, 90, 180]
const GROUPS = 4

type Pt = { t: number; v: number }

interface Row {
  from: number
  to: number
  now: boolean
  cells: ({ median: number; up: number } | null)[]
}

// The days cut into four equal groups by implied volatility, and what the price did after them
function outcomes(iv: Pt[], price: Pt[]): Row[] {
  const at = new Map(price.map((p) => [p.t, p.v]))
  const sorted = iv.toSorted((a, b) => a.v - b.v)
  const last = iv.at(-1)?.v
  const cut = (k: number): number => Math.floor((k * sorted.length) / GROUPS)
  return Array.from({ length: GROUPS }, (_, k) => {
    const days = sorted.slice(cut(k), cut(k + 1))
    const next = sorted[cut(k + 1)]?.v ?? Infinity
    return {
      from: days[0].v,
      to: days[days.length - 1].v,
      now: last !== undefined && last >= (k === 0 ? -Infinity : days[0].v) && last < next,
      cells: HORIZONS.map((n) => {
        const moves = days.flatMap((d) => {
          const [a, b] = [at.get(d.t), at.get(d.t + n * DAY)]
          return a === undefined || b === undefined ? [] : [(b / a - 1) * 100]
        })
        return moves.length === 0
          ? null
          : {
              median: median(moves),
              up: (moves.filter((m) => m > 0).length / moves.length) * 100
            }
      })
    }
  })
}

// Under the implied volatility chart: did a high or a low level say anything about the next months?
function VolOutcomes(): React.JSX.Element | null {
  const all = useSeries(IDS)
  const iv = all['dvol']?.data?.points
  const price = all['btc-price']?.data?.points
  const rows = useMemo(
    () => (iv && price && iv.length >= 400 ? outcomes(iv, price) : []),
    [iv, price]
  )
  if (rows.length === 0) return null
  return (
    <div className="oc-detail">
      <div className="oc-detail-head">
        <b>{t('cyVolTable')}</b>
        <InfoDot text={t('cyVolTableInfo')} align="right" />
      </div>
      <div className="h-scroll">
        <table className="oc-check-table cy-vol">
          <thead>
            <tr>
              <th>{IV_INDEX}</th>
              {HORIZONS.map((n) => (
                <th key={n}>{t('cyVolAfter').replace('{n}', String(n))}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.from} className={r.now ? 'cy-now' : ''}>
                <td>
                  {r.from.toFixed(0)}–{r.to.toFixed(0)}
                  {r.now ? ` · ${t('cyVolNow')}` : ''}
                </td>
                {r.cells.map((c, i) => (
                  <td key={HORIZONS[i]}>
                    {c ? (
                      <>
                        <b className={c.median >= 0 ? 'up' : 'down'}>
                          {c.median >= 0 ? '+' : ''}
                          {c.median.toFixed(0)}%
                        </b>{' '}
                        · {c.up.toFixed(0)}% ↑
                      </>
                    ) : (
                      '—'
                    )}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  )
}

export default VolOutcomes
