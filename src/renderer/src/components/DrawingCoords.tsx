import { useState } from 'react'
import { t } from '../i18n'
import type { Drawing, DrawingPoint } from '../../../shared/drawings'
import { autoDecimals, axisDigits, useAppearance } from '../lib/appearance'
import { coordText, exactText, parseCoord } from '../lib/coordText'
import { KINDS } from '../lib/drawingKinds'
import { fromZoneWall, toZoneWall } from '../lib/localeSettings'
import type { DrawingsApi } from '../lib/useDrawings'

// Same rule as the chart's axis: a date in UTC on daily (or longer) bars, date and time in the zone of the app on
// intraday ones
const dayText = (time: number): string => new Date(time * 1000).toISOString().slice(0, 10)
const dayOf = (s: string): number | null => {
  const ms = Date.parse(`${s}T00:00:00Z`)
  return Number.isFinite(ms) ? ms / 1000 : null
}

// A field that follows the drawing (a drag of the line), except while it is being typed in. The value is applied when
// the field is left or with Enter (one undo step), not at each key: "1" on the way to "100000" would move the line.
// A price is shown rounded: left as it was, nothing is written, so the drawing does not move.
function Field({
  value,
  type,
  title,
  onValue
}: {
  value: string
  type: 'text' | 'date' | 'datetime-local'
  title: string
  onValue: (text: string) => void // an invalid value is ignored: the field goes back
}): React.JSX.Element {
  const [typed, setTyped] = useState<string | null>(null) // null = not being edited
  return (
    <input
      type={type}
      title={title}
      aria-label={title}
      inputMode={type === 'text' ? 'decimal' : undefined}
      spellCheck={false}
      className={'ds-coord' + (type === 'text' ? '' : ' ds-coord-date')}
      value={typed ?? value}
      onChange={(e) => setTyped(e.target.value)}
      onBlur={() => {
        if (typed !== null && typed !== value) onValue(typed)
        setTyped(null)
      }}
      onKeyDown={(e) => {
        if (e.key === 'Enter') e.currentTarget.blur()
      }}
    />
  )
}

// "Coordinates" of the ⚙ panel: price and / or time of each point (one line each), typed instead of dragged
function DrawingCoords({
  d,
  drawings,
  intraday,
  lastPrice
}: {
  d: Drawing
  drawings: DrawingsApi
  intraday: boolean
  lastPrice: number // of the chart: it gives the decimals of its price axis
}): React.JSX.Element {
  const def = KINDS[d.kind]
  const digits = axisDigits(useAppearance(), lastPrice)
  const setPoint = (i: number, patch: Partial<DrawingPoint>): void =>
    drawings.update(d.id, { points: d.points.map((p, k) => (k === i ? { ...p, ...patch } : p)) })
  const many = d.points.length > 1
  return (
    <>
      {d.points.map((p, i) => (
        <div className="ds-row" key={i}>
          {many && <span>{i + 1}</span>}
          {def.anchor === 'y' && <span>{t('setCoordPrice')}</span>}
          {def.anchor === 'x' && <span>{t('setCoordTime')}</span>}
          {def.anchor !== 'x' && (
            <Field
              type="text"
              title={`${t('setCoordPrice')}: ${exactText(p.price)}`}
              // an indicator pane has its own axis: the decimals then come from the value
              value={coordText(p.price, d.pane ? autoDecimals(p.price) : digits)}
              onValue={(s) => {
                const v = parseCoord(s, p.price)
                if (v !== null) setPoint(i, { price: v })
              }}
            />
          )}
          {def.anchor !== 'y' && (
            <Field
              title={t('setCoordTime')}
              type={!intraday ? 'date' : 'datetime-local'}
              value={!intraday ? dayText(p.time) : toZoneWall(p.time)}
              onValue={(s) => {
                const time = !intraday ? dayOf(s) : fromZoneWall(s)
                if (time !== null) setPoint(i, { time })
              }}
            />
          )}
        </div>
      ))}
    </>
  )
}

export default DrawingCoords
