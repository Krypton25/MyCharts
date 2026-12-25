// Flags of the currencies, drawn for a disc of 8 to 9 px: the colours and the main shape only, on a 10 x 10 square.

const box = (fill: string, x = 0, y = 0, w = 10, h = 10): string =>
  `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${fill}"/>`
const dot = (fill: string, r: number, x = 5, y = 5): string =>
  `<circle cx="${x}" cy="${y}" r="${r}" fill="${fill}"/>`
const line = (d: string, color: string, width: number): string =>
  `<path d="${d}" stroke="${color}" stroke-width="${width}" fill="none"/>`

const bands = (...colors: string[]): string =>
  colors.map((c, i) => box(c, 0, (i * 10) / colors.length, 10, 10 / colors.length)).join('')
const columns = (a: string, b: string, c: string): string =>
  box(a, 0, 0, 3.4) + box(b, 3.3, 0, 3.4) + box(c, 6.6, 0, 3.4)
const nordic = (field: string, cross: string, inner?: string): string =>
  box(field) +
  line('M4 0V10M0 5H10', cross, inner ? 3 : 2) +
  (inner ? line('M4 0V10M0 5H10', inner, 1.4) : '')
const union = (scale: number): string =>
  `<g transform="scale(${scale})">` +
  box('#1f3f87') +
  line('M0 0L10 10M10 0L0 10', '#fff', 2) +
  line('M0 0L10 10M10 0L0 10', '#c8202f', 0.8) +
  line('M5 0V10M0 5H10', '#fff', 3.4) +
  line('M5 0V10M0 5H10', '#c8202f', 2) +
  '</g>'

const FLAGS: Record<string, string> = {
  USD:
    bands('#c8313e', '#fff', '#c8313e', '#fff', '#c8313e', '#fff', '#c8313e') +
    box('#2f3f77', 0, 0, 5.4, 5.7),
  EUR:
    box('#1e4aa8') +
    '<circle cx="5" cy="5" r="2.9" fill="none" stroke="#ffd21f" stroke-width="1.2" stroke-dasharray="1.1 1.18"/>',
  GBP: union(1),
  JPY: box('#fff') + dot('#c8202f', 2.8),
  CAD:
    columns('#d32b2b', '#fff', '#d32b2b') + '<path d="M5 2.4L6.5 5 5 7.4 3.5 5z" fill="#d32b2b"/>',
  AUD:
    box('#1f3f87') +
    union(0.5) +
    dot('#fff', 1, 2.6, 7.6) +
    dot('#fff', 0.8, 7.4, 3) +
    dot('#fff', 0.8, 7.4, 7.4),
  NZD: box('#1f3f87') + union(0.5) + dot('#e0394a', 0.9, 7.4, 2.8) + dot('#e0394a', 0.9, 7.4, 7.6),
  CHF: box('#d52b1e') + line('M5 2V8M2 5H8', '#fff', 2),
  CNY:
    box('#d8261c') +
    dot('#ffd21f', 1.5, 3.6, 4) +
    dot('#ffd21f', 0.6, 6.4, 2.6) +
    dot('#ffd21f', 0.6, 6.8, 5),
  HKD: box('#d8261c') + dot('#fff', 2.4) + dot('#d8261c', 0.8),
  MXN: columns('#1d7a4c', '#fff', '#c8202f') + dot('#8a5a2b', 1.1),
  BRL: box('#1f9a48') + '<path d="M5 1.4L9 5 5 8.6 1 5z" fill="#ffd21f"/>' + dot('#24408e', 1.7),
  SEK: nordic('#1f6aa8', '#ffcf1f'),
  NOK: nordic('#c8202f', '#fff', '#1f3a7a'),
  DKK: nordic('#c8202f', '#fff'),
  TRY: box('#d8261c') + dot('#fff', 2.5, 4.6) + dot('#d8261c', 2, 5.4),
  INR: bands('#f39a35', '#fff', '#238a3b') + dot('#24408e', 1),
  KRW:
    box('#fff') +
    '<path d="M2.4 5a2.6 2.6 0 0 1 5.2 0z" fill="#c8202f"/><path d="M2.4 5a2.6 2.6 0 0 0 5.2 0z" fill="#1f4a9a"/>',
  SGD: bands('#d8303a', '#fff') + dot('#fff', 1.3, 3.6, 2.8),
  ZAR:
    box('#c8313e') +
    box('#24408e', 0, 5, 10, 5) +
    line('M0 0L4.4 5L0 10M4 5H10', '#fff', 3.4) +
    line('M0 0L4.4 5L0 10M4 5H10', '#1d7a4c', 2),
  PLN: bands('#fff', '#d8303a'),
  IDR: bands('#d8303a', '#fff'),
  HUF: bands('#c8313e', '#fff', '#3a7a52'),
  RUB: bands('#fff', '#2a55a8', '#d0302f'),
  THB: bands('#b8283c', '#fff', '#2f3a6b', '#2f3a6b', '#fff', '#b8283c'),
  ILS:
    box('#fff') +
    box('#2a55c8', 0, 1.6, 10, 1.4) +
    box('#2a55c8', 0, 7, 10, 1.4) +
    dot('#2a55c8', 1)
}
const SAME: Record<string, string> = { CNH: 'CNY', USDT: 'USD', USDC: 'USD', FDUSD: 'USD' }

// The drawing for a currency, null when there is none
export const flagOf = (code: string): string | null => FLAGS[SAME[code] ?? code] ?? null
