import type { Candle } from '../../../shared/types'
import type { IndicatorLabel } from '../../../shared/indicators'
import { DIV_OSCILLATORS, type DivOscillator } from '../../../shared/backtestSettings'
import {
  againstTrend,
  divergenceGap,
  divergenceOf,
  failedPairs,
  oscillator,
  swingPairs
} from '../../../shared/autodraw/divergenceBacktest'
import { bool, num, str, type Values } from '../../../shared/autodraw/harmonicSetup'
import { dmi } from '../../../shared/ta'
import { alpha, line, text, type Drawn } from './autoDrawKit'

// MC Divergences (ScriptDef.native 'autoDivergences'): the divergences of the Patterns backtest (same swings, same
// oscillators, same rules: shared/autodraw/divergenceBacktest.ts) as labels on the price. The sources that diverge on
// the same two swings share one label: regular or hidden depends on the price alone, so they always agree on it.

const SHORT: Record<DivOscillator, string> = {
  RSI: 'RSI',
  'MACD histogram': 'MACD hist',
  'MACD signal line': 'MACD signal',
  Stochastic: 'Stoch',
  CCI: 'CCI',
  MFI: 'MFI',
  Momentum: 'Mom',
  OBV: 'OBV',
  'Momentum wave': 'Wave'
}

const FADE = 0.3 // opacity left to a divergence against a strong trend
const FADED_TEXT = '#9598a1'
const FAILED = 0.6 // opacity left to a divergence whose second swing did not hold: no background, dotted, crossed
const PER_LINE = 2 // sources on one line of a label

const sourceLines = (names: string[]): string =>
  names
    .flatMap((_, i) => (i % PER_LINE === 0 ? [names.slice(i, i + PER_LINE).join(' + ')] : []))
    .join(' +\n')

const barsText = (n: number): string => `${n} ${n === 1 ? 'bar' : 'bars'}`

// Labels as symbols only: a chevron pointing at the bar (none of NS MA Cloud's symbols), larger with each source that
// diverges
const SYMBOL_PX = [9, 13, 17, 21, 26] // 1, 2, 3, 4, 5 sources and more
const symbolPx = (count: number): string => String(SYMBOL_PX[Math.min(count, SYMBOL_PX.length) - 1])

const KINDS = {
  'regular:up': ['Bull div', 'Bullish', '#26a69a'],
  'hidden:up': ['Hidden bull div', 'Hidden bullish', '#1895bf99'],
  'regular:down': ['Bear div', 'Bearish', '#ef5350'],
  'hidden:down': ['Hidden bear div', 'Hidden bearish', '#e6803799']
} as const

export function runDivergences(candles: Candle[], v: Values): Drawn & { warnings: string[] } {
  const rsi = DIV_OSCILLATORS.filter((o) => o.id === 'RSI')
  const picked = [
    ...rsi.map((o) => ({ ...o, title: 'RSI', on: true })),
    ...rsi.map((o) => ({ ...o, title: 'Second RSI', length: 7, on: false })),
    ...DIV_OSCILLATORS.filter((o) => o.id !== 'RSI').map((o) => ({
      ...o,
      title: o.id,
      on: o.id === 'MACD histogram'
    }))
  ]
    .filter((o) => bool(v, o.title, o.on))
    .map((o) => {
      const length =
        o.length === null
          ? 0
          : Math.min(200, Math.max(2, Math.round(num(v, `${o.title} length`, o.length))))
      return { id: o.id, length, name: SHORT[o.id] + (o.length === null ? '' : length) }
    })
  // both RSI on the same length: one source
  const sources = picked
    .filter((o, i) => picked.findIndex((x) => x.name === o.name) === i)
    .map((o) => ({ name: o.name, values: oscillator(candles, { osc: o.id, length: o.length }) }))
  const needed = Math.max(1, Math.round(num(v, 'Sources needed', 1)))
  const minGap = Math.max(0, num(v, 'Minimum gap', 0))
  const trend = bool(v, 'Fade against a strong trend', true) ? dmi(candles) : null
  const minAdx = Math.max(1, num(v, 'Strong trend ADX', 25))
  const lines = bool(v, 'Line between the two swings', true)
  const background = bool(v, 'Label background', true)
  const symbols = str(v, 'Labels', 'Text') === 'Symbols'
  const pivot = Math.max(2, Math.round(num(v, 'Pivot bars', 5)))
  const withFailed = bool(v, 'Failed divergences', true)
  const failureOf = failedPairs(candles, pivot)
  const early = str(v, 'Entry', 'Confirmed pattern') === 'Early entry'
  const all = swingPairs(candles, pivot, early).flatMap((pair) => {
    const found = sources.flatMap((s) => {
      const kind = divergenceOf(pair, s.values, minGap)
      return kind ? [{ name: s.name, kind, gap: divergenceGap(pair, s.values) }] : []
    })
    if (found.length < needed) return []
    const failed = failureOf(pair)
    if (failed && !withFailed) return []
    const [name, title, color] = KINDS[`${found[0].kind}:${pair.b.high ? 'down' : 'up'}`]
    const faded = trend !== null && againstTrend(pair, trend, minAdx)
    const own = str(v, `${title} color`, color)
    return bool(v, `${title} divergence`, true)
      ? [
          {
            ...pair,
            name,
            kind: found[0].kind,
            found,
            faded,
            failed,
            color: failed ? alpha(own, FAILED) : faded ? alpha(own, FADE) : own
          }
        ]
      : []
  })
  // the latest ones that hold; the failed ones come on top, over the same bars
  const holding = all.filter((d) => !d.failed)
  const past = Math.max(1, Math.round(num(v, 'Past shown', 50)))
  const shown = holding.length > past ? all.slice(all.indexOf(holding[holding.length - past])) : all

  return {
    boxes: [],
    warnings: [],
    lines: lines
      ? shown.map((d) =>
          line(
            d.a.index,
            d.a.price,
            d.b.index,
            d.b.price,
            d.color,
            d.failed ? 'dotted' : d.kind === 'hidden' ? 'dashed' : 'solid'
          )
        )
      : [],
    labels: shown.map((d): IndicatorLabel => {
      const names = d.found.map((f) => f.name).join(' + ')
      const boxed = background && !d.failed
      const label = text(
        d.b.index,
        d.b.price,
        `${sourceLines(d.found.map((f) => f.name))}\n${d.failed ? '✕ ' : ''}${d.name}`,
        boxed ? alpha(d.color, 0.85) : d.color,
        d.b.high ? 'label_down' : 'label_up'
      )
      const gaps = d.found.map((f) => `${f.name} ${f.gap === null ? '?' : f.gap.toFixed(1)}`)
      const bars = d.known - d.b.index
      const failure = d.failed
        ? `\nFailed: the price went beyond this swing ${barsText(d.failed.bar - d.b.index)} after it. The Patterns backtest counts it`
        : ''
      return {
        ...label,
        yloc: d.b.high ? 'abovebar' : 'belowbar',
        nudge: true,
        ...(boxed ? {} : { color: 'rgba(0,0,0,0)', textColor: d.color }),
        ...(d.faded && !d.failed ? { textColor: FADED_TEXT } : {}),
        ...(symbols
          ? {
              text: '',
              color: d.color,
              style: `chevron_${d.b.high ? 'down' : 'up'}${d.failed ? '_barred' : d.kind === 'hidden' ? '_thin' : ''}`,
              size: symbolPx(d.found.length),
              nudge: false // always against its bar, whatever the other labels
            }
          : {}),
        tooltip: `${d.name}: ${names}\nGap: ${gaps.join(', ')}\nKnown ${barsText(bars)} after the swing${failure}${d.faded && !d.failed ? '\nFaded: against a strong trend' : ''}`
      }
    })
  }
}
