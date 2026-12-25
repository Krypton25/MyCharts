import { autoDecimals } from './appearance'
import { WHOLE_FROM, axisBig } from './format'

// The price of a point of a drawing, as a text field shows it and reads it back (DrawingCoords.tsx).

// Written like the price axis: `digits` decimals, whole numbers from 100,000, 1.235T from a million. No thousands
// separators below: the field is edited.
export function coordText(v: number, digits: number): string {
  const a = Math.abs(v)
  if (Math.round(a) >= 1e6) return axisBig(v) ?? String(v)
  if (a >= WHOLE_FROM) return v.toFixed(0)
  // too fine for the decimals of the axis: "0.00" would say nothing
  const lost = a > 0 && Number(v.toFixed(digits)) === 0
  return v.toFixed(lost ? Math.max(digits, autoDecimals(v)) : digits)
}

// Every digit that means something, for the tooltip of the field
export const exactText = (v: number): string => {
  const [mantissa, exp] = v.toPrecision(12).split('e')
  if (exp === undefined) return mantissa.includes('.') ? mantissa.replace(/\.?0+$/, '') : mantissa
  const e = Number(exp)
  return e < 0 ? v.toFixed(Math.min(100, 11 - e)).replace(/\.?0+$/, '') : v.toFixed(0)
}

const UNITS: Record<string, number> = { k: 1e3, m: 1e6, b: 1e9, t: 1e12 }

// What was typed: 45123.5, 45,123.5, 45123,5, 3.05T, 1.2e-5. "1,234" is read as the closest to the price being edited
// (1234 or 1.234). null: not a number.
export function parseCoord(text: string, current: number): number | null {
  const m = /^([+-]?[\d.,]+(?:e[+-]?\d+)?)([kmbt]?)$/i.exec(text.replace(/[\s$']/g, ''))
  if (!m) return null
  const unit = UNITS[m[2].toLowerCase()] ?? 1
  // 15 digits: 2.0155T is 2015500000000, not 2015499999999.9998
  const read = (s: string): number =>
    /^[+-]?(\d+\.?\d*|\.\d+)(e[+-]?\d+)?$/i.test(s)
      ? Number((Number(s) * unit).toPrecision(15))
      : NaN
  const grouped = /^[+-]?\d{1,3}(,\d{3})+(\.\d*)?$/.test(m[1])
    ? read(m[1].replaceAll(',', ''))
    : NaN
  const decimal = read(m[1].replace(',', '.'))
  const far = (v: number): number =>
    Math.abs(Math.log(Math.abs(v) || 1e-12) - Math.log(Math.abs(current) || 1e-12))
  const [best] = [grouped, decimal].filter(Number.isFinite).sort((a, b) => far(a) - far(b))
  return best ?? null
}
