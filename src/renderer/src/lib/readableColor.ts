// A script colour that would vanish on the chart background (white plots on the Light theme, black ones on Dark)
// is drawn with the same hue, lightness flipped: white becomes black, pale yellow becomes dark olive. Only the
// colours the script chose are touched: a colour the person picked in the Style tab is drawn as picked.

import { CHART_COLORS, type ThemeName } from './chartTheme'

const MIN_CONTRAST = 1.8 // WCAG ratio below which a thin line is hard to see (white on Light gray: 1.7)
const LIGHTNESS_STEP = 0.05

// A text written in the colour of a curve (legend): on a pale theme it takes some of the text colour, orange on white
// has a contrast of 2. The share is set by the theme (--data-ink, css/base.css).
export const inkOf = (color: string): string =>
  `color-mix(in srgb, ${color} var(--data-ink), var(--text))`

type Rgba = [number, number, number, number]

function parse(c: string): Rgba | null {
  const s = c.trim().toLowerCase()
  const hex = /^#([0-9a-f]{3,8})$/.exec(s)?.[1]
  if (hex) {
    const full =
      hex.length <= 4
        ? hex
            .split('')
            .map((ch) => ch + ch)
            .join('')
        : hex
    if (full.length !== 6 && full.length !== 8) return null
    const n = (i: number): number => parseInt(full.slice(i, i + 2), 16)
    return [n(0), n(2), n(4), full.length === 8 ? n(6) / 255 : 1]
  }
  const fn = /^rgba?\(([^)]+)\)$/.exec(s)?.[1]
  if (fn) {
    const v = fn
      .split(/[\s,/]+/)
      .filter(Boolean)
      .map(Number)
    if (v.length < 3 || v.some((x) => !Number.isFinite(x))) return null
    return [v[0], v[1], v[2], v[3] ?? 1]
  }
  return null
}

// Fully transparent (a colour that is not set is not: it has a default)
export const isClear = (color: string | null): boolean => color !== null && parse(color)?.[3] === 0

const channel = (v: number): number => {
  const x = v / 255
  return x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4
}
const luminance = ([r, g, b]: Rgba): number =>
  0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b)
const contrast = (a: number, b: number): number => (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05)

// Same hue and saturation, lightness l -> 1 - l. A vivid colour is in the middle, where the mirror changes nothing (lime
// on white, green on Light gray): the lightness then goes on, away from the background, until the line is seen.
function flipLightness([r, g, b, a]: Rgba, bg: number): string {
  const [R, G, B] = [r / 255, g / 255, b / 255]
  const max = Math.max(R, G, B)
  const min = Math.min(R, G, B)
  const l = (max + min) / 2
  const d = max - min
  const sat = d === 0 ? 0 : d / (1 - Math.abs(2 * l - 1))
  const hue =
    d === 0 ? 0 : max === R ? ((G - B) / d + 6) % 6 : max === G ? (B - R) / d + 2 : (R - G) / d + 4
  const away = bg > 0.18 ? -LIGHTNESS_STEP : LIGHTNESS_STEP
  const seen = (nl: number): boolean => contrast(luminance(hsl(hue, sat, nl)), bg) >= MIN_CONTRAST
  const reach = (nl: number): number =>
    seen(nl) || nl + away < 0 || nl + away > 1 ? nl : reach(nl + away)
  const [r2, g2, b2] = hsl(hue, sat, reach(1 - l))
  return `rgba(${r2}, ${g2}, ${b2}, ${a})`
}
function hsl(hue: number, sat: number, nl: number): Rgba {
  const c = (1 - Math.abs(2 * nl - 1)) * sat
  const x = c * (1 - Math.abs((hue % 2) - 1))
  const m = nl - c / 2
  const [r1, g1, b1] =
    hue < 1
      ? [c, x, 0]
      : hue < 2
        ? [x, c, 0]
        : hue < 3
          ? [0, c, x]
          : hue < 4
            ? [0, x, c]
            : hue < 5
              ? [x, 0, c]
              : [c, 0, x]
  const to = (v: number): number => Math.round((v + m) * 255)
  return [to(r1), to(g1), to(b1), 1]
}

const memo = new Map<string, string>()

// `color` as it should be drawn on `background` (a hex colour of the chart theme)
export function readable(color: string, background: string): string {
  const key = `${color}|${background}`
  const hit = memo.get(key)
  if (hit !== undefined) return hit
  const fg = parse(color)
  const bg = parse(background)
  const out =
    fg && bg && fg[3] > 0.15 && contrast(luminance(fg), luminance(bg)) < MIN_CONTRAST
      ? flipLightness(fg, luminance(bg))
      : color
  if (memo.size > 2000) memo.clear()
  memo.set(key, out)
  return out
}

// The same for what is painted straight on the chart (marks and labels of a script), whose theme is read here
const chartBackground = (): string =>
  CHART_COLORS[(document.documentElement.dataset.theme ?? 'dark') as ThemeName]?.background ??
  CHART_COLORS.dark.background
export const onChart = (color: string): string => readable(color, chartBackground())

// Text of a label: white on a see-through box vanishes on a pale chart, the chart shows through it
const MIN_TEXT_CONTRAST = 3
const INKS = ['#12151b', '#ffffff']
export function inkOnBox(box: string, text: string): string {
  const background = chartBackground()
  const key = `${text}|${box}|${background}`
  const hit = memo.get(key)
  if (hit !== undefined) return hit
  const [bg, over, ink] = [parse(background), parse(box), parse(text)]
  const mix = (i: 0 | 1 | 2): number => (bg && over ? over[i] * over[3] + bg[i] * (1 - over[3]) : 0)
  const under = luminance([mix(0), mix(1), mix(2), 1])
  const against = (c: Rgba): number => contrast(luminance(c), under)
  const best = INKS.reduce((a, b) => (against(parse(a)!) >= against(parse(b)!) ? a : b))
  const out = bg && over && ink && ink[3] > 0.5 && against(ink) < MIN_TEXT_CONTRAST ? best : text
  memo.set(key, out)
  return out
}
