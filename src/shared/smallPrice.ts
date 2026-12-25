// Prices with three zeros or more after the decimal point, written the way crypto sites do: the number of zeros as a
// subscript, then the figures. 0.0001234 = 0.0₃1234, 0.000001 = 0.0₅1.
const SUBSCRIPTS = '₀₁₂₃₄₅₆₇₈₉'
const FROM = 0.001
const FIGURES = 4

const subscript = (n: number): string => [...String(n)].map((d) => SUBSCRIPTS[Number(d)]).join('')

// Zeros between the decimal point and the first figure: 0.05 = 1, 0.0001 = 3
export const leadingZeros = (v: number): number =>
  Math.max(0, -Number(Math.abs(v).toExponential().split('e')[1]) - 1)

// Decimals that show such a price with its four figures (null: the price is not that small)
export const smallDecimals = (v: number): number | null => {
  const a = Math.abs(v)
  return a > 0 && a < FROM ? Math.min(12, leadingZeros(a) + FIGURES) : null
}

// The text of such a price, at most `decimals` places after the point; null when it is not that small, or when nothing
// of it is left at that precision (the caller then writes it as usual)
export function smallPrice(v: number, decimals = 20): string | null {
  const a = Math.abs(v)
  if (!(a > 0 && a < FROM)) return null
  const figures = Math.min(FIGURES, decimals - leadingZeros(a))
  if (figures < 1) return null
  const [mantissa, exponent] = a.toExponential(figures - 1).split('e')
  const zeros = -Number(exponent) - 1
  if (zeros < 3) return null // 0.00099999 rounds to 0.001
  return `${v < 0 ? '-' : ''}0.0${subscript(zeros)}${mantissa.replace('.', '').replace(/0+$/, '')}`
}

// A price in a label or a message: 2 decimals from 100, 4 from 1, 6 under, and the small ones with their figures
export function priceText(p: number): string {
  const a = Math.abs(p)
  const plain = p.toFixed(a >= 100 ? 2 : a >= 1 ? 4 : 6)
  return smallPrice(p) ?? (plain.includes('.') ? plain.replace(/\.?0+$/, '') : plain)
}
