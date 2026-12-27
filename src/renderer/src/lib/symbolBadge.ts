import {
  cryptoBase,
  currencyPair,
  futureRoot,
  isCryptoSource,
  METAL_CODES
} from '../../../shared/logos'
import { flagOf } from './badgeFlags'

// Badge drawn for a symbol without a logo: two letters on a colour of its own for a coin (disc) or a stock (tile), the
// two flags of a currency pair, a small icon for the other families. Flat and without the white backdrop of the real
// logos, so it cannot be taken for one. An SVG data URL, like the logos: the image of the chart draws it the same way.

const BADGE_MARK = ';kind=badge'
export const isBadge = (src: string): boolean => src.slice(0, 60).includes(BADGE_MARK)
// The badges that say which symbol they stand for: a tab can show them alone
export const badgeNamesSymbol = (providerId: string): boolean => providerId === 'cryptocap'

// White letters stay readable on all of them, and they stand out on the dark and the light themes
const COLORS = [
  '#3b6ea8',
  '#2e7d6b',
  '#8a5a2b',
  '#7a4fa3',
  '#a8475a',
  '#4a6b2f',
  '#5a5fb0',
  '#8f5d12',
  '#27707f',
  '#8c3f7d',
  '#5c6670',
  '#a8452b'
]
const colorOf = (text: string): string => {
  const hash = [...text].reduce(
    (h, c) => Math.imul(h ^ (c.codePointAt(0) ?? 0), 16777619),
    2166136261
  )
  return COLORS[(hash >>> 0) % COLORS.length]
}

const stroke = (d: string, width = 1.6): string =>
  `<path d="${d}" fill="none" stroke="#fff" stroke-width="${width}" stroke-linecap="round" stroke-linejoin="round"/>`
const solid = (d: string): string => `<path d="${d}" fill="#fff"/>`

const ICONS = {
  metal: solid('M5.2 5h5.6L13 11H3z'),
  oil: solid('M8 2.6C10.2 5.6 11.6 7.4 11.6 9.4a3.6 3.6 0 0 1-7.2 0C4.4 7.4 5.8 5.6 8 2.6z'),
  gas: solid(
    'M8.6 2.4c.4 2.4 3.2 3.6 3.2 7a3.8 3.8 0 0 1-7.6 0c0-1.7.8-2.7 1.7-3.6.2 1 .6 1.5 1.2 1.8C7 5.8 7.4 3.8 8.6 2.4z'
  ),
  grain: stroke(
    'M8 13.4V4M8 6.4L5 4.4M8 6.4L11 4.4M8 9.2L5 7.2M8 9.2L11 7.2M8 12L5 10M8 12L11 10',
    1.5
  ),
  soft: solid('M12.6 3.4C6.6 3 3.4 6 3.6 10.2L2.8 12.6 4 13.2 5.2 11.4C10 12.2 12.8 9 12.6 3.4z'),
  livestock: solid(
    'M2.6 4.2L5.6 5.2H10.4L13.4 4.2 12.4 7.2 10.8 7.6 9.8 12.6H6.2L5.2 7.6 3.6 7.2z'
  ),
  index: solid('M3 9h2.4v4H3zM6.8 6.2h2.4V13H6.8zM10.6 3h2.4v10h-2.4z'),
  volatility: stroke('M2.4 8.6H4.4L6.2 4 9 12.4 11 7.4H13.6'),
  rate:
    stroke('M11.4 4.2L4.6 11.8') +
    '<circle cx="5.2" cy="5" r="1.6" fill="#fff"/><circle cx="10.8" cy="11" r="1.6" fill="#fff"/>',
  money: stroke('M3.4 5.2H12.6M3.4 8H12.6M3.4 10.8H12.6', 1.8),
  chain: stroke('M7 5.4H5.2a2.6 2.6 0 0 0 0 5.2H7M9 5.4h1.8a2.6 2.6 0 0 1 0 5.2H9M6 8h4', 1.5),
  pool: stroke('M9.4 8a3 3 0 1 1-6 0 3 3 0 0 1 6 0zM12.6 8a3 3 0 1 1-6 0 3 3 0 0 1 6 0z', 1.4),
  formula:
    stroke('M4 8H12', 1.8) +
    '<circle cx="8" cy="4.6" r="1.3" fill="#fff"/><circle cx="8" cy="11.4" r="1.3" fill="#fff"/>'
}
type Icon = keyof typeof ICONS

const svg = (body: string): string =>
  `data:image/svg+xml${BADGE_MARK},` +
  encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" width="64" height="64" viewBox="0 0 16 16">${body}</svg>`
  )
const tile = (color: string): string => `<rect width="16" height="16" rx="3.5" fill="${color}"/>`
const disc = (color: string): string => `<circle cx="8" cy="8" r="8" fill="${color}"/>`

const iconBadge = (icon: Icon, color: string): string => svg(tile(color) + ICONS[icon])

function letters(text: string, back: (color: string) => string): string {
  const shown = [...text].slice(0, /^[\x20-\x7e]/.test(text) ? 2 : 1).join('')
  const size = shown.length === 1 ? 10 : 8
  return svg(
    back(colorOf(text)) +
      `<text x="8" y="${8 + size * 0.36}" text-anchor="middle" font-family="Segoe UI, system-ui, sans-serif" ` +
      `font-weight="700" font-size="${size}" fill="#fff">${shown.replace(/[<&]/g, '')}</text>`
  )
}

// Market cap series: a short name (T, T2, T3 for TOTAL, TOTAL2, TOTAL3), in a disc for a dominance (.D), underlined
// without the stablecoins (ES), over an orange band when measured in bitcoin
const CAP_NAMES: Record<string, string> = {
  TOTAL: 'T',
  TOTAL2: 'T2',
  TOTAL3: 'T3',
  TOTALE50: '50',
  TOTALE100: '100',
  OTHERS: 'Ot',
  'STABLE.C': '$'
}
function capBadge(sym: string): string {
  const share = sym.endsWith('.D')
  const inBtc = !share && /.BTC$/.test(sym)
  const series = sym.replace(share ? /\.D$/ : inBtc ? /BTC$/ : /$^/, '')
  const noStables = /^(TOTAL\w*|OTHERS)ES$/.test(series)
  const base = noStables ? series.slice(0, -2) : series
  const name = CAP_NAMES[base] ?? base.slice(0, 3)
  const size = [11, 8.8, 6.8][Math.min(name.length, 3) - 1]
  const middle = noStables || inBtc ? 7 : 8
  return svg(
    (share ? disc : tile)(colorOf(base)) +
      (inBtc
        ? '<path d="M0 12.6H16A3.5 3.5 0 0 1 12.5 16H3.5A3.5 3.5 0 0 1 0 12.6z" fill="#f7931a"/>'
        : '') +
      (noStables
        ? `<rect x="4" y="${inBtc ? 10.8 : 12}" width="8" height="1.4" fill="#fff"/>`
        : '') +
      `<text x="8" y="${middle + size * 0.36}" text-anchor="middle" font-family="Segoe UI, system-ui, sans-serif" ` +
      `font-weight="700" font-size="${size}" fill="#fff">${name.replace(/[<&]/g, '')}</text>`
  )
}

// A currency in a disc: its flag, or the first letter of its code
const coinOfCurrency = (code: string, id: string, x: number): string =>
  `<g transform="translate(${x} ${x})"><clipPath id="${id}"><circle cx="5" cy="5" r="5"/></clipPath>` +
  `<g clip-path="url(#${id})">${
    flagOf(code) ??
    `<rect width="10" height="10" fill="${colorOf(code)}"/><text x="5" y="7.4" text-anchor="middle" ` +
      `font-family="Segoe UI, system-ui, sans-serif" font-weight="700" font-size="7" fill="#fff">${code[0]}</text>`
  }</g><circle cx="5" cy="5" r="4.8" fill="none" stroke="#000" stroke-opacity=".3" stroke-width=".4"/></g>`
// The first currency in front of the second, with a gap cut between the two
const pairBadge = (base: string, quote: string): string =>
  svg(
    '<mask id="m"><rect width="16" height="16" fill="#fff"/><circle cx="5" cy="5" r="5.8" fill="#000"/></mask>' +
      `<g mask="url(#m)">${coinOfCurrency(quote, 'q', 6)}</g>${coinOfCurrency(base, 'b', 0)}`
  )

const METAL_COLORS: Record<string, string> = {
  GC: '#a87b0c',
  MGC: '#a87b0c',
  SI: '#75808c',
  SIL: '#75808c',
  HG: '#a85a2a',
  MHG: '#a85a2a',
  PL: '#56788a',
  PA: '#6d6f93'
}
const METAL_FUTURES: Record<string, string> = { XAU: 'GC', XAG: 'SI', XPT: 'PL', XPD: 'PA' }
const metalBadge = (root: string): string => iconBadge('metal', METAL_COLORS[root] ?? '#75808c')

const FAMILIES: [Icon, string, string][] = [
  ['oil', '#3d4650', 'CL MCL BZ RB HO QM'],
  ['gas', '#2f6f9f', 'NG QG MNG'],
  ['grain', '#8f6a14', 'ZC ZW KE ZS ZM ZL ZO ZR'],
  ['soft', '#7a4a2c', 'KC SB CC CT OJ LBS LBR'],
  ['livestock', '#8a4b4b', 'LE GF HE DC'],
  ['rate', '#5a5fb0', 'ZB UB ZN TN ZF ZT ZQ SR1 SR3 GE']
]
const FAMILY_OF = new Map(
  FAMILIES.flatMap(([icon, color, roots]) =>
    roots.split(' ').map((root): [string, () => string] => [root, () => iconBadge(icon, color)])
  )
)
// Currency futures of the CME
const CURRENCY_FUTURES: Record<string, string> = {
  '6E': 'EUR',
  M6E: 'EUR',
  '6J': 'JPY',
  '6B': 'GBP',
  M6B: 'GBP',
  '6A': 'AUD',
  M6A: 'AUD',
  '6C': 'CAD',
  '6S': 'CHF',
  '6N': 'NZD',
  '6M': 'MXN',
  '6L': 'BRL',
  '6Z': 'ZAR'
}
const futureBadge = (root: string): string =>
  METAL_COLORS[root]
    ? metalBadge(root)
    : CURRENCY_FUTURES[root]
      ? pairBadge(CURRENCY_FUTURES[root], 'USD')
      : (FAMILY_OF.get(root)?.() ?? iconBadge('index', colorOf(root)))

const VOLATILITY = /^\^(V?VIX|SKEW|MOVE|VXN|RVX|GVZ|OVX)/
const RATES = /^\^(IRX|FVX|TNX|TYX)$/
const MACRO_RATE = /\d+[YM]|FFR|RATE|SOFR/

function draw(providerId: string, sym: string): string {
  if (providerId === 'calc') return iconBadge('formula', '#5c6670')
  if (providerId === 'dexpools') return iconBadge('pool', colorOf(sym))
  if (providerId === 'onchain') return iconBadge('chain', '#8f5d12')
  if (providerId === 'cryptocap') return capBadge(sym)
  if (providerId === 'macro')
    return MACRO_RATE.test(sym) ? iconBadge('rate', '#5a5fb0') : iconBadge('money', '#2e7d6b')

  const pair = currencyPair(providerId, sym)
  if (pair)
    return METAL_CODES.has(pair[0])
      ? metalBadge(METAL_FUTURES[pair[0]])
      : pairBadge(pair[0], pair[1])
  if (isCryptoSource(providerId)) return letters(cryptoBase(sym) ?? sym, disc)
  const root = futureRoot(sym)
  if (root === 'DX' || /^(DX-Y\.NYB|\^NYICDX)$/.test(sym)) return letters('$', disc)
  if (root) return futureBadge(root)
  if (VOLATILITY.test(sym)) return iconBadge('volatility', '#a8475a')
  if (RATES.test(sym)) return iconBadge('rate', '#5a5fb0')
  if (/^\^|^000\d{3}\.SS$|^399\d{3}\.SZ$/.test(sym)) return iconBadge('index', colorOf(sym))
  const coin = /^([A-Z0-9]+)[-/](USD|USDT|USDC|EUR|GBP|JPY|CAD|AUD|BTC|ETH)$/.exec(sym)
  return coin ? letters(coin[1], disc) : letters(sym.replace(/\..*$/, ''), tile)
}

const drawn = new Map<string, string>()
export function symbolBadge(providerId: string, symbol: string): string | null {
  const sym = symbol.trim().toUpperCase()
  if (!sym) return null
  const key = `${providerId}|${sym}`
  const badge = drawn.get(key) ?? draw(providerId, sym)
  drawn.set(key, badge)
  return badge
}
