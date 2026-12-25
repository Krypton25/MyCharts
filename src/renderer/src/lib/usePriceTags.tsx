import { useCallback, useEffect, useRef, useState, type RefObject } from 'react'
import type { ISeriesApi, SeriesType } from 'lightweight-charts'
import { t } from '../i18n'
import { timeframeSeconds } from './timeframes'
import type { Candle, Timeframe } from '../../../shared/types'
import { sessionAt, type Market, type UsSession } from '../../../shared/usMarket'

type Outside = Extract<UsSession, 'pre' | 'post' | 'overnight'>
const TAGS: Record<Outside, { text: string; tip: Parameters<typeof t>[0] }> = {
  pre: { text: 'Pre', tip: 'sessPreTip' },
  post: { text: 'Post', tip: 'sessPostTip' },
  overnight: { text: 'Overnight', tip: 'sessOvernightTip' }
}

const two = (n: number): string => String(n).padStart(2, '0')
const timeLeft = (s: number): string =>
  s >= 86_400
    ? `${Math.floor(s / 86_400)}d ${two(Math.floor((s % 86_400) / 3600))}h`
    : s >= 3600
      ? `${Math.floor(s / 3600)}:${two(Math.floor((s % 3600) / 60))}:${two(s % 60)}`
      : `${Math.floor(s / 60)}:${two(s % 60)}`

interface Options {
  mainSeriesRef: RefObject<ISeriesApi<SeriesType> | null>
  barsRef: RefObject<Candle[]> // on screen, Live included
  empty: boolean
  timeframe: Timeframe
  countdown: boolean // Settings > Appearance
  market: Market | null // a US or Toronto stock on an intraday chart
}

// Beside the last price of the axis: the time left before the bar closes, and "Pre" / "Post" / "Overnight" when it
// belongs to that session. Only shown / hidden goes through React: the text is written every second, and the tags follow
// the last price through the chart's own paints (onPaint, given to PaintHookPrimitive), so the whole chart is not
// rendered again every second.
export function usePriceTags({
  mainSeriesRef,
  barsRef,
  empty,
  timeframe,
  countdown,
  market
}: Options): { view: React.JSX.Element | null; onPaint: () => void } {
  const [counting, setCounting] = useState(false)
  const [session, setSession] = useState<Outside | null>(null)
  const text = useRef('')
  const textEl = useRef<HTMLSpanElement | null>(null)
  const boxEl = useRef<HTMLDivElement | null>(null)
  const top = useRef(0)

  // The tags at the last price
  const follow = useCallback((): number | null => {
    const last = barsRef.current.at(-1)
    const y = last ? (mainSeriesRef.current?.priceToCoordinate(last.close) ?? null) : null
    if (y !== null && y - 9 !== top.current) {
      top.current = y - 9
      if (boxEl.current) boxEl.current.style.top = `${top.current}px`
    }
    return y
  }, [barsRef, mainSeriesRef])

  useEffect(() => {
    if (empty || (!countdown && !market)) {
      setCounting(false)
      setSession(null)
      return
    }
    const step = timeframeSeconds(timeframe)
    const tick = (): void => {
      const last = barsRef.current.at(-1)
      const shown = follow() !== null
      if (!last || !shown) return
      const now = Date.now() / 1000
      // Nothing to count down when the last bar is older than one bar (a closed market, or stale data)
      const left = last.time + step - now
      const counts = countdown && left > 0 && left <= step * 1.5
      if (counts) {
        text.current = timeLeft(Math.floor(left))
        if (textEl.current) textEl.current.textContent = text.current
      }
      setCounting(counts)
      const kind = market && now - last.time < step * 3 ? sessionAt(market, last.time) : 'regular'
      setSession(kind === 'regular' || kind === 'closed' ? null : kind)
    }
    tick()
    const id = window.setInterval(tick, 1000)
    return () => window.clearInterval(id)
  }, [empty, countdown, market, timeframe, barsRef, follow])

  // The coordinates are those of the paint about to happen: read them once it is done. The hook is called for every
  // update of the views (about 14 per paint with indicator panes): one frame asked at a time
  const on = counting || session !== null
  const onRef = useRef(on)
  onRef.current = on
  const frame = useRef(0)
  const onPaint = useCallback((): void => {
    if (frame.current || !onRef.current) return
    frame.current = window.requestAnimationFrame(() => {
      frame.current = 0
      follow()
    })
  }, [follow])
  useEffect(() => () => window.cancelAnimationFrame(frame.current), [])

  const view = on ? (
    <div ref={boxEl} className="price-tags" style={{ right: 3, top: top.current }}>
      {session && (
        <span
          className={'session-tag ' + session}
          data-settings="sessions"
          title={t(TAGS[session].tip)}
        >
          {TAGS[session].text}
        </span>
      )}
      {counting && (
        <span
          ref={(el) => {
            textEl.current = el
            if (el) el.textContent = text.current
          }}
          className="bar-countdown"
        />
      )}
    </div>
  ) : null
  return { view, onPaint }
}
