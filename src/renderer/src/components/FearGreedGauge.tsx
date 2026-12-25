import { t } from '../i18n'

// An analogue dial for a 0-100 index: coloured zones, a needle, the value and its label, with yesterday / last week /
// last month underneath. Fear & Greed by default; the Altcoin Season Index passes its own zones and title.
export interface DialZone {
  to: number
  color: string
}
export const FEAR_GREED_ZONES: DialZone[] = [
  { to: 25, color: '#f23645' }, // extreme fear
  { to: 45, color: '#f57c00' }, // fear
  { to: 55, color: '#f0b90b' }, // neutral
  { to: 75, color: '#8bc34a' }, // greed
  { to: 100, color: '#26a69a' } // extreme greed
]
export const ALT_SEASON_ZONES: DialZone[] = [
  { to: 25, color: '#f7931a' }, // bitcoin season
  { to: 75, color: '#8a8f98' }, // neither
  { to: 100, color: '#6b8cff' } // altcoin season
]

// A point of the half circle: 0 on the left, 100 on the right
function at(v: number, r: number, cx: number, cy: number): [number, number] {
  const a = Math.PI * (1 - v / 100)
  return [cx + r * Math.cos(a), cy - r * Math.sin(a)]
}

function arc(from: number, to: number, r: number, cx: number, cy: number): string {
  const [x1, y1] = at(from, r, cx, cy)
  const [x2, y2] = at(to, r, cx, cy)
  return `M ${x1} ${y1} A ${r} ${r} 0 0 1 ${x2} ${y2}`
}

interface Props {
  value?: number
  label?: string
  history?: { yesterday?: number; week?: number; month?: number }
  title?: string
  zones?: DialZone[]
  ends?: [string, string] // words under the two ends of the dial
  info?: React.ReactNode
}

function FearGreedGauge({
  value,
  label,
  history,
  title,
  zones = FEAR_GREED_ZONES,
  ends,
  info
}: Props): React.JSX.Element {
  const ZONES = zones
  const colorOf = (v: number): string =>
    ZONES.find((z) => v <= z.to)?.color ?? ZONES[ZONES.length - 1].color
  const zoneStyle = (x: number | null | undefined): React.CSSProperties | undefined =>
    x == null ? undefined : ({ '--zone': colorOf(x) } as React.CSSProperties)
  const w = 200
  const cx = w / 2
  const cy = 96
  const r = 80
  const v = value === undefined ? null : Math.max(0, Math.min(100, value))
  const [nx, ny] = v === null ? [cx, cy] : at(v, r - 14, cx, cy)
  return (
    <div className="fg-box">
      <div className="fg-title">
        {title ?? t('ocFearGreed')}
        {info}
      </div>
      <svg
        viewBox={`0 0 ${w} ${cy + 14}`}
        className="fg-svg"
        role="img"
        aria-label={v === null ? '—' : `${v} ${label ?? ''}`}
      >
        {ZONES.map((z, i) => {
          const d = arc((i === 0 ? 0 : ZONES[i - 1].to) + 0.6, z.to - 0.6, r, cx, cy) // each zone starts where the last ended
          return (
            <path
              key={z.to}
              d={d}
              stroke={z.color}
              strokeWidth={14}
              fill="none"
              strokeLinecap="butt"
            />
          )
        })}
        {ends && (
          <>
            <text x={cx - r} y={cy + 13} className="fg-end" textAnchor="middle">
              {ends[0]}
            </text>
            <text x={cx + r} y={cy + 13} className="fg-end" textAnchor="middle">
              {ends[1]}
            </text>
          </>
        )}
        {[0, 25, 50, 75, 100].map((tick) => {
          const [x, y] = at(tick, r + 11, cx, cy)
          return (
            <text key={tick} x={x} y={y + 3} className="fg-tick" textAnchor="middle">
              {tick}
            </text>
          )
        })}
        {v !== null && (
          <>
            <line x1={cx} y1={cy} x2={nx} y2={ny} className="fg-needle" />
            <circle cx={cx} cy={cy} r={5} className="fg-hub" />
          </>
        )}
      </svg>
      <div className="fg-value" style={zoneStyle(v)}>
        <b>{v === null ? '—' : v}</b> <span>{label ?? ''}</span>
      </div>
      {history && (
        <div className="fg-history">
          {(
            [
              ['ocFgYesterday', history.yesterday],
              ['ocFgWeek', history.week],
              ['ocFgMonth', history.month]
            ] as const
          ).map(([k, h]) => (
            <span key={k}>
              {t(k)}{' '}
              <b className="fg-was" style={zoneStyle(h)}>
                {h ?? '—'}
              </b>
            </span>
          ))}
        </div>
      )}
    </div>
  )
}

export default FearGreedGauge
