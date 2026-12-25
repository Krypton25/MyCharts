import { useCallback, useEffect, useMemo, useRef, useState } from 'react'

// Symbols stacked on the chart next to the main one. As on TradingView they are drawn as lines and the price
// axis switches to percent, so every curve starts from the left edge of the screen at 0 % and what you read is
// the distance between them since then.

const KEY = 'compare' // the first chart; the others add ":<n>"
export const comparePrefKey = (cell: string): string => (cell ? `${KEY}:${cell}` : KEY)

export interface CompareSeriesDef {
  id: string
  providerId: string
  symbol: string
  color: string
  width: number
  visible: boolean
}

export const COMPARE_COLORS = [
  '#42a5f5',
  '#ab47bc',
  '#ffa726',
  '#26c6da',
  '#ec407a',
  '#9ccc65',
  '#8d6e63',
  '#78909c'
]

export interface CompareApi {
  list: CompareSeriesDef[]
  add: (providerId: string, symbol: string) => void
  remove: (id: string) => void
  update: (id: string, patch: Partial<CompareSeriesDef>) => void
  clear: () => void
}

function sanitizeOne(raw: unknown, index: number): CompareSeriesDef | null {
  const x = (typeof raw === 'object' && raw !== null ? raw : {}) as Record<string, unknown>
  if (typeof x.providerId !== 'string' || typeof x.symbol !== 'string' || x.symbol === '')
    return null
  const width =
    typeof x.width === 'number' && Number.isFinite(x.width)
      ? Math.max(1, Math.min(4, Math.round(x.width)))
      : 2
  return {
    id: typeof x.id === 'string' && x.id !== '' ? x.id : `${x.providerId}|${x.symbol}`,
    providerId: x.providerId,
    symbol: x.symbol,
    color:
      typeof x.color === 'string' && /^#[0-9a-fA-F]{6}$/.test(x.color)
        ? x.color
        : COMPARE_COLORS[index % COMPARE_COLORS.length],
    width,
    visible: x.visible !== false
  }
}

export function sanitizeCompare(raw: unknown): CompareSeriesDef[] {
  if (!Array.isArray(raw)) return []
  const out: CompareSeriesDef[] = []
  for (const item of raw.slice(0, 8)) {
    const def = sanitizeOne(item, out.length)
    if (def && !out.some((d) => d.id === def.id)) out.push(def)
  }
  return out
}

// The compared symbols of one chart, kept in the profile like its indicators
export function useCompare(
  profileId: string | null,
  ready: boolean,
  cell = '',
  reloadKey = 0
): CompareApi {
  const prefKey = comparePrefKey(cell)
  const [list, setList] = useState<CompareSeriesDef[]>([])
  const loadedRef = useRef(false)
  const latestRef = useRef<CompareSeriesDef[]>([])

  useEffect(() => {
    if (!ready) return
    let cancelled = false
    loadedRef.current = false
    void window.api.prefs.get().then((res) => {
      if (cancelled || !res.ok) return
      latestRef.current = sanitizeCompare(res.prefs[prefKey])
      setList(latestRef.current)
      loadedRef.current = true
    })
    return () => {
      cancelled = true
    }
  }, [ready, profileId, prefKey, reloadKey])

  const save = useCallback(
    (next: CompareSeriesDef[]): void => {
      latestRef.current = next
      setList(next)
      if (loadedRef.current)
        void window.api.prefs.set({ key: prefKey, value: next.length === 0 ? undefined : next })
    },
    [prefKey]
  )

  const add = useCallback(
    (providerId: string, symbol: string): void => {
      const id = `${providerId}|${symbol}`
      const cur = latestRef.current
      if (cur.some((d) => d.id === id) || cur.length >= 8) return
      save([
        ...cur,
        {
          id,
          providerId,
          symbol,
          color: COMPARE_COLORS[cur.length % COMPARE_COLORS.length],
          width: 2,
          visible: true
        }
      ])
    },
    [save]
  )
  const remove = useCallback(
    (id: string): void => save(latestRef.current.filter((d) => d.id !== id)),
    [save]
  )
  const update = useCallback(
    (id: string, patch: Partial<CompareSeriesDef>): void =>
      save(
        latestRef.current.map((d, i) =>
          d.id === id ? (sanitizeOne({ ...d, ...patch }, i) ?? d) : d
        )
      ),
    [save]
  )
  const clear = useCallback((): void => save([]), [save])

  return useMemo(() => ({ list, add, remove, update, clear }), [list, add, remove, update, clear])
}

// A chart asked to compare a symbol from somewhere else (the watchlist menu, for instance). The active chart
// picks it up: only one chart is active at a time, so the request carries no address.
type Listener = (providerId: string, symbol: string) => void
const listeners = new Set<Listener>()

export function requestCompare(providerId: string, symbol: string): void {
  listeners.forEach((l) => l(providerId, symbol))
}

export function onCompareRequest(listener: Listener): () => void {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}
