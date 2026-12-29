import {
  cryptoBase,
  currencyPair,
  futureRoot,
  isCryptoSource,
  METAL_CODES
} from '../../../shared/logos'
import { tradfiBase } from '../../../shared/hyperliquid'
import { flagOf } from './badgeFlags'
import {
  formulaName,
  indexName,
  macroName,
  onchainName,
  shortName,
  TRADFI_AS,
  type BadgeName
} from './badgeNames'

// Badge drawn for a symbol without a logo. It says which symbol it is, so that a tab can show it alone: a short name on
// a colour of its own (a disc for a coin, a tile for the rest), with a small emblem for the family (oil, metal, flag of
// a rate...), or the two flags of a currency pair. Flat and without the white backdrop of the real logos, so it cannot
// be taken for one. An SVG data URL, like the logos: the image of the chart draws it the same way.

const BADGE_MARK = ';kind=badge'
const UNNAMED_MARK = ';kind=badge-unnamed' // a formula that cannot be read: nothing to write in it
export const isBadge = (src: string): boolean => src.slice(0, 60).includes(BADGE_MARK)
export const badgeNamesSymbol = (src: string): boolean => !src.slice(0, 60).includes(UNNAMED_MARK)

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
  volatility: stroke('M2.4 8.6H4.4L6.2 4 9 12.4 11 7.4H13.6'),
  rate:
    stroke('M11.4 4.2L4.6 11.8') +
    '<circle cx="5.2" cy="5" r="1.6" fill="#fff"/><circle cx="10.8" cy="11" r="1.6" fill="#fff"/>',
  formula:
    stroke('M4 8H12', 1.8) +
    '<circle cx="8" cy="4.6" r="1.3" fill="#fff"/><circle cx="8" cy="11.4" r="1.3" fill="#fff"/>'
}
type Icon = keyof typeof ICONS

const svg = (body: string, mark = BADGE_MARK): string =>
  `data:image/svg+xml${mark},` +
  encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" width="64" height="64" viewBox="0 0 16 16">${body}</svg>`
  )
const tile = (color: string): string => `<rect width="16" height="16" rx="3.5" fill="${color}"/>`
const disc = (color: string): string => `<circle cx="8" cy="8" r="8" fill="${color}"/>`

const SIZES = [11, 8.8, 6.8, 5.6] // of a name of 1, 2, 3 and 4 characters
const WIDEST = 13.6 // of the 16 of a badge
const widthOf = (text: string): number =>
  [...text].reduce((w, c) => w + (/[MW%]/.test(c) ? 0.93 : /[NOQGDHU]/.test(c) ? 0.75 : 0.61), 0)
// Smaller when wide letters (MNQ) would touch the edges
function written(text: string, x: number, y: number, wanted: number): string {
  const size = Math.min(wanted, WIDEST / widthOf(text)).toFixed(1)
  return (
    `<text x="${x}" y="${y + Number(size) * 0.36}" text-anchor="middle" font-family="Segoe UI, system-ui, sans-serif" ` +
    `font-weight="700" font-size="${size}" fill="#fff">${text.replace(/[<&]/g, '')}</text>`
  )
}
const sizeOf = (text: string): number => SIZES[Math.min(Math.max(text.length, 1), 4) - 1]

type Back = (color: string) => string
// One name in the middle, or two lines (with a thin line between them for a ratio)
const nameBadge = ([top, bottom]: BadgeName, back: Back, color: string, ratio = false): string =>
  svg(
    back(color) +
      (bottom === undefined
        ? written(top, 8, 8, sizeOf(top))
        : written(top, 8, 4.7, 6.6) +
          written(bottom, 8, 11.4, 6.6) +
          (ratio ? '<rect x="3" y="7.7" width="10" height=".7" fill="#fff"/>' : ''))
  )
// A name over a small emblem
const emblemBadge = (name: string, emblem: string, color: string): string =>
  svg(tile(color) + written(name, 8, 5, Math.min(sizeOf(name), 7.6)) + emblem)
const iconEmblem = (icon: Icon): string =>
  `<g transform="translate(4.4 8.6) scale(.45)">${ICONS[icon]}</g>`
const flagEmblem = (currency: string): string =>
  `<clipPath id="f"><rect width="10" height="7" y="1.5" rx="1.2"/></clipPath>` +
  `<g transform="translate(4.4 8.4) scale(.72)" clip-path="url(#f)">${flagOf(currency) ?? ''}</g>`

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
  const middle = noStables || inBtc ? 7 : 8
  return svg(
    (share ? disc : tile)(colorOf(base)) +
      (inBtc
        ? '<path d="M0 12.6H16A3.5 3.5 0 0 1 12.5 16H3.5A3.5 3.5 0 0 1 0 12.6z" fill="#f7931a"/>'
        : '') +
      (noStables
        ? `<rect x="4" y="${inBtc ? 10.8 : 12}" width="8" height="1.4" fill="#fff"/>`
        : '') +
      written(name, 8, middle, sizeOf(name))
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

const METALS: Record<string, string> = {
  GC: '#a87b0c',
  MGC: '#a87b0c',
  XAU: '#a87b0c',
  SI: '#75808c',
  SIL: '#75808c',
  XAG: '#75808c',
  HG: '#a85a2a',
  MHG: '#a85a2a',
  PL: '#56788a',
  XPT: '#56788a',
  PA: '#6d6f93',
  XPD: '#6d6f93',
  ALI: '#5c6670'
}
const RATE_COLOR = '#5a5fb0'
const FAMILIES: [Icon, string, string][] = [
  ['oil', '#3d4650', 'CL MCL BZ RB HO QM'],
  ['gas', '#2f6f9f', 'NG QG MNG TTF'],
  ['grain', '#8f6a14', 'ZC ZW KE ZS ZM ZL ZO ZR'],
  ['soft', '#7a4a2c', 'KC SB CC CT OJ LBS LBR'],
  ['livestock', '#8a4b4b', 'LE GF HE DC'],
  ['rate', RATE_COLOR, 'ZB UB ZN TN ZF ZT ZQ SR1 SR3 GE 2YY 5YY 10Y 30Y']
]
const FAMILY_OF = new Map(
  FAMILIES.flatMap(([icon, color, roots]) =>
    roots.split(' ').map((root): [string, [Icon, string]] => [root, [icon, color]])
  )
)
const metalBadge = (name: string): string => emblemBadge(name, iconEmblem('metal'), METALS[name])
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
function futureBadge(root: string): string {
  if (METALS[root]) return metalBadge(root)
  if (CURRENCY_FUTURES[root])
    return emblemBadge(root, flagEmblem(CURRENCY_FUTURES[root]), '#27707f')
  const family = FAMILY_OF.get(root)
  return family
    ? emblemBadge(root, iconEmblem(family[0]), family[1])
    : nameBadge([root], tile, colorOf(root))
}

const VOLATILITY = /^\^(V?VIX|VOL|SKEW|MOVE|VXN|RVX|GVZ|OVX)/
const RATES = /^\^(IRX|FVX|TNX|TYX)$/
const DOLLAR_INDEX = /^(DX=F|DX-Y\.NYB|\^NYICDX)$/

function drawMacro(sym: string): string {
  const { name, country } = macroName(sym)
  const color = /\d+[YM]|FFR|DFR|STR|CALL|POLICY/.test(sym) ? RATE_COLOR : '#2e7d6b'
  return country
    ? emblemBadge(name, flagEmblem(country), color)
    : nameBadge([name], tile, colorOf(sym))
}

function drawFormula(expr: string): string {
  const formula = formulaName(expr)
  return formula
    ? nameBadge(formula.name, tile, '#5c6670', formula.ratio)
    : svg(tile('#5c6670') + ICONS.formula, UNNAMED_MARK)
}

// "solana:7xKX...": the network and the end of the address, the only thing that differs
const drawPool = (sym: string): string =>
  nameBadge([sym.slice(0, 3), sym.slice(-3)], disc, colorOf(cryptoBase(sym) ?? sym))

function draw(providerId: string, sym: string): string {
  if (providerId === 'calc') return drawFormula(sym)
  if (providerId === 'dexpools') return drawPool(sym)
  if (providerId === 'onchain') return nameBadge(onchainName(sym), tile, '#8f5d12')
  if (providerId === 'cryptocap') return capBadge(sym)
  if (providerId === 'macro') return drawMacro(sym)
  const tradfi = tradfiBase(sym)
  if (tradfi)
    return TRADFI_AS[tradfi]
      ? draw('equities', TRADFI_AS[tradfi])
      : nameBadge([tradfi.slice(0, 3)], tile, colorOf(tradfi))

  const pair = currencyPair(providerId, sym)
  if (pair) return METAL_CODES.has(pair[0]) ? metalBadge(pair[0]) : pairBadge(pair[0], pair[1])
  if (isCryptoSource(providerId))
    return nameBadge([shortName(providerId, sym)], disc, colorOf(cryptoBase(sym) ?? sym))
  if (DOLLAR_INDEX.test(sym) || futureRoot(sym) === 'DX')
    return emblemBadge('DXY', flagEmblem('USD'), '#2e7d6b')
  const root = futureRoot(sym)
  if (root) return futureBadge(root)
  if (VOLATILITY.test(sym)) return emblemBadge(indexName(sym), iconEmblem('volatility'), '#a8475a')
  if (RATES.test(sym)) return emblemBadge(indexName(sym), iconEmblem('rate'), RATE_COLOR)
  if (/^\^|^000\d{3}\.SS$|^399\d{3}\.SZ$/.test(sym))
    return nameBadge([indexName(sym)], tile, colorOf(sym))
  const coin = /^([A-Z0-9]+)[-/](USD|USDT|USDC|EUR|GBP|JPY|CAD|AUD|BTC|ETH)$/.exec(sym)
  return nameBadge(
    [shortName('', coin ? coin[1] : sym.replace(/\..*$/, ''))],
    coin ? disc : tile,
    colorOf(sym)
  )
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
