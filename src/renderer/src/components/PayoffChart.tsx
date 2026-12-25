import { useEffect, useId, useMemo, useRef, useState } from 'react'
import { t } from '../i18n'
import { useAppearance } from '../lib/appearance'
import { pnlAt, samplePrices, type Position } from '../../../shared/optionPayoff'
import { CONTRACT_SIZE, type Strategy } from '../../../shared/optionStrategies'

const HEIGHT = 132
const TOP = 16 // room for the reading of the pointer and the label of the current price
const BOTTOM = 16 // price axis
const SIDE = 4

const priceText = (v: number): string =>
  v.toLocaleString('en-US', { maximumFractionDigits: v >= 1000 ? 0 : v >= 20 ? 1 : 2 })

const moneyText = (perShare: number): string => {
  const v = Math.round(perShare * CONTRACT_SIZE)
  return `${v < 0 ? '−' : v > 0 ? '+' : ''}$${Math.abs(v).toLocaleString('en-US')}`
}

// Three to five round prices for the axis
function ticksOf(lo: number, hi: number): number[] {
  const raw = (hi - lo) / 4
  const base = 10 ** Math.floor(Math.log10(raw))
  const step = [1, 2, 2.5, 5, 10].map((m) => m * base).find((s) => s >= raw) ?? raw
  const first = Math.ceil(lo / step)
  return Array.from({ length: Math.floor(hi / step) - first + 1 }, (_, i) => (first + i) * step)
}

// Price range shown: every strike and near breakeven, the current price, and at least the usual move until the expiry
function rangeOf(s: Strategy, spot: number, move: number): [number, number] {
  const marks = [
    spot - move,
    spot + move,
    ...s.breakevens.filter((b) => Math.abs(b - spot) < 4 * move), // one far away would flatten the rest
    ...s.legs.flatMap((l) => (l.strike === undefined ? [] : [l.strike])),
    ...(s.later ? [s.later.leg.strike as number] : [])
  ]
  const [lo, hi] = [Math.min(...marks), Math.max(...marks)]
  const pad = (hi - lo) * 0.12
  return [Math.max(0, lo - pad), hi + pad]
}

// Result of a strategy at the expiry against the price of the underlying, for one lot: profit above the zero line,
// loss under it, breakevens as dots, the current price as a dashed line. The dashed curve is the position after the
// second step, for a spread entered in two steps.
export function PayoffChart({
  s,
  horizon,
  spot,
  move
}: {
  s: Strategy
  horizon: number
  spot: number
  move: number // one standard deviation until the expiry, in price
}): React.JSX.Element {
  const { upColor, downColor } = useAppearance()
  const id = useId()
  const hostRef = useRef<HTMLDivElement>(null)
  const [width, setWidth] = useState(0)
  const [at, setAt] = useState<number | null>(null) // price under the pointer

  useEffect(() => {
    const el = hostRef.current
    if (!el) return
    const ro = new ResizeObserver(() => setWidth(el.clientWidth))
    ro.observe(el)
    return () => ro.disconnect()
  }, [])

  const { lo, hi, curve, after, min, max, position } = useMemo(() => {
    const position: Position = { legs: s.legs, net: s.net, horizon }
    const [lo, hi] = rangeOf(s, spot, move)
    const points = (p: Position): { x: number; y: number }[] =>
      samplePrices(p, lo, hi, 160).map((x) => ({ x, y: pnlAt(p, x) }))
    const curve = points(position)
    const later: Position | undefined = s.later && {
      legs: [...s.legs, s.later.leg],
      net: s.net + s.later.leg.price,
      horizon
    }
    const after = later ? points(later) : []
    const ys = [...curve, ...after].map((p) => p.y)
    return {
      lo,
      hi,
      curve,
      after,
      min: Math.min(0, ...ys),
      max: Math.max(0, ...ys),
      position
    }
  }, [s, horizon, spot, move])

  const span = max - min || 1
  const x = (price: number): number => SIDE + ((price - lo) / (hi - lo)) * (width - 2 * SIDE)
  const y = (v: number): number => TOP + 12 + ((max - v) / span) * (HEIGHT - TOP - BOTTOM - 24)
  const zero = y(0)
  const line = (ps: { x: number; y: number }[]): string =>
    ps.map((p, i) => `${i ? 'L' : 'M'}${x(p.x).toFixed(1)},${y(p.y).toFixed(1)}`).join('')
  const area = `${line(curve)}L${x(hi).toFixed(1)},${zero}L${x(lo).toFixed(1)},${zero}Z`

  // Maximum gain and loss: written over the middle of its level when the curve reaches it here, else, with an arrow,
  // on the side where the curve goes on
  const extreme = (
    gain: boolean
  ): { text: string; px: number; py: number; anchor: 'start' | 'middle' | 'end' } => {
    const limit = gain ? s.maxProfit : -s.maxLoss
    const best = gain ? Math.max(...curve.map((p) => p.y)) : Math.min(...curve.map((p) => p.y))
    const level = curve.filter((p) => Math.abs(p.y - best) < 0.001 * span)
    const inside = Math.abs(limit - best) < 0.02 * span
    const est = s.estimated && gain ? '≈ ' : ''
    const value = Number.isFinite(limit) ? est + moneyText(limit) : t('stgUnlimited')
    const last = level[level.length - 1].x
    const middle = x(inside ? (level[0].x + last) / 2 : last)
    const anchor = middle > width - 50 ? 'end' : middle < 50 ? 'start' : 'middle'
    return {
      text: (inside ? '' : gain ? '↑ ' : '↓ ') + value,
      px: anchor === 'end' ? width - SIDE : anchor === 'start' ? SIDE : middle,
      py: gain ? y(best) - 4 : y(best) + 11,
      anchor
    }
  }
  const price = at === null ? null : Math.min(hi, Math.max(lo, at))
  const flip = x(spot) > width * 0.7

  return (
    <div className="payoff" ref={hostRef}>
      {width > 0 && (
        <svg
          width={width}
          height={HEIGHT}
          role="img"
          aria-label={t('stgChartLabel')}
          onPointerMove={(e) => {
            const px = e.clientX - e.currentTarget.getBoundingClientRect().left
            const scale = e.currentTarget.getBoundingClientRect().width / width // interface size (CSS zoom)
            setAt(lo + ((px / scale - SIDE) / (width - 2 * SIDE)) * (hi - lo))
          }}
          onPointerLeave={() => setAt(null)}
        >
          <clipPath id={`${id}up`}>
            <rect x={0} y={0} width={width} height={zero} />
          </clipPath>
          <clipPath id={`${id}down`}>
            <rect x={0} y={zero} width={width} height={HEIGHT - zero} />
          </clipPath>
          {[
            { side: 'up', color: upColor },
            { side: 'down', color: downColor }
          ].map(({ side, color }) => (
            <g key={side} clipPath={`url(#${id}${side})`}>
              <path d={area} fill={color} fillOpacity={0.2} />
              <path d={line(curve)} fill="none" stroke={color} strokeWidth={2} />
            </g>
          ))}
          <line className="payoff-zero" x1={SIDE} x2={width - SIDE} y1={zero} y2={zero} />
          {after.length > 0 && <path className="payoff-after" d={line(after)} />}
          <line className="payoff-spot" x1={x(spot)} x2={x(spot)} y1={TOP} y2={HEIGHT - BOTTOM} />
          {price === null && (
            <text x={x(spot) + (flip ? 3 : -3)} y={11} textAnchor={flip ? 'end' : 'start'}>
              {t('stgChartNow').replace('{price}', priceText(spot))}
            </text>
          )}
          {[true, false].map((gain) => {
            const e = extreme(gain)
            return (
              <text key={String(gain)} className="strong" x={e.px} y={e.py} textAnchor={e.anchor}>
                {e.text}
              </text>
            )
          })}
          {s.breakevens
            .filter((b) => b > lo && b < hi)
            .map((b) => {
              // above the losing side, where the curve is under the zero line
              const left = pnlAt(position, b + (hi - lo) / 100) > 0
              return (
                <g key={b}>
                  <circle className="payoff-be" cx={x(b)} cy={zero} r={3.5} />
                  <text x={x(b) + (left ? -6 : 6)} y={zero - 5} textAnchor={left ? 'end' : 'start'}>
                    {priceText(b)}
                  </text>
                </g>
              )
            })}
          {ticksOf(lo, hi).map((v) => {
            const px = x(v)
            return px < 14 || px > width - 14 ? null : (
              <text key={v} className="payoff-tick" x={px} y={HEIGHT - 4} textAnchor="middle">
                {priceText(v)}
              </text>
            )
          })}
          {price !== null && (
            <>
              <line
                className="payoff-cursor"
                x1={x(price)}
                x2={x(price)}
                y1={TOP}
                y2={HEIGHT - BOTTOM}
              />
              <circle className="payoff-be" cx={x(price)} cy={y(pnlAt(position, price))} r={3.5} />
              <text className="strong" x={SIDE} y={11}>
                {t('stgChartAt')
                  .replace('{price}', priceText(price))
                  .replace('{result}', moneyText(pnlAt(position, price)))}
              </text>
            </>
          )}
        </svg>
      )}
    </div>
  )
}
