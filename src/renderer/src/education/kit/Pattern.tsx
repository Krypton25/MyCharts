import { PATTERN_BARS, type PatternId } from '../candlePatterns'
import type { Box } from './layout'
import { Candles, Level, Pane, Zone } from './Svg'

// A candlestick pattern: it stands out on a band, the bars before and after it are faded, and two levels say what would
// confirm it and what would cancel it.

export type Way = 'up' | 'down' | 'both'

export function Pattern({
  id,
  way,
  box,
  title
}: {
  id: PatternId
  way: Way
  box?: Box
  title?: string
}): React.JSX.Element {
  const { before, pattern, after, gap } = PATTERN_BARS[id]
  const all = [...before, ...pattern, ...after]
  const lo = Math.min(...all.map((b) => b.l))
  const hi = Math.max(...all.map((b) => b.h))
  const top = Math.max(...pattern.map((b) => b.h))
  const bottom = Math.min(...pattern.map((b) => b.l))
  const pad = (hi - lo) * 0.12
  const first = pattern[0].x
  const last = pattern[pattern.length - 1].x
  const end = box ? all.length + 0.2 : all.length + 4.5 // room for the words on the right when alone
  const words = !box
  const names = {
    up: ['Confirmed above', 'Cancelled below'],
    down: ['Cancelled above', 'Confirmed below'],
    both: ['Break up', 'Break down']
  }[way]
  const tones = {
    up: ['accent', 'muted'],
    down: ['muted', 'accent'],
    both: ['accent', 'accent']
  } as const
  return (
    <Pane box={box} x={[-0.8, end]} y={[lo - pad, hi + pad]} title={title}>
      <Zone x={[first - 0.5, last + 0.5]} t="muted" />
      {gap && (
        <Zone
          x={[first - 0.5, end]}
          y={gap}
          t="warn"
          label={words || pattern.length < 3 ? 'Gap' : undefined}
          at="right"
        />
      )}
      <Candles bars={[...before, ...after]} dim />
      <Candles bars={pattern} />
      <Level
        x={[first - 0.5, end]}
        y={top}
        t={tones[way][0]}
        label={words ? names[0] : undefined}
      />
      <Level
        x={[first - 0.5, end]}
        y={bottom}
        t={tones[way][1]}
        label={words ? names[1] : undefined}
        place="below"
      />
    </Pane>
  )
}
