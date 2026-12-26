import { useEffect, useState } from 'react'
import { weekendNow, weekendRest } from '../../../shared/usMarket'

const read = (): ReturnType<typeof weekendNow> => weekendNow(Date.now() / 1000)

// Tells whether a symbol is resting for the weekend, read again every minute (small mark of the watchlist and the chart)
export function useWeekend(): (providerId: string, symbol: string) => boolean {
  const [now, setNow] = useState(read)
  useEffect(() => {
    const id = window.setInterval(() => {
      const next = read()
      setNow((cur) => (cur.exchange === next.exchange && cur.sunday === next.sunday ? cur : next))
    }, 60_000)
    return () => window.clearInterval(id)
  }, [])
  return (providerId, symbol) => {
    const rest = weekendRest(providerId, symbol)
    return rest !== null && now[rest]
  }
}
