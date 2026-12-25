import { useCallback, useSyncExternalStore } from 'react'
import { isOnline, subscribe as onOnline } from './online'
import { useVisibleInterval } from './visibility'
import type { OnchainSeriesResponse } from '../../../shared/onchain'
import { errorText } from '../../../shared/values'

// The ₿ panel's series, shared by its cards and detailed charts (one download per series, whatever shows it).
// What the database holds is shown at once; then each series is asked for fresh values, one after the other, the
// series on screen first. The main process downloads only what its source's refresh time allows.

export type Loaded = {
  points: { t: number; v: number }[]
  fetchedAt: number
  stale: boolean
  tag: string
}
export type SeriesState = {
  status: 'queued' | 'loading' | 'ok' | 'error' | 'quota'
  data?: Loaded
  error?: string
  updating?: boolean
}

const REFRESH_AFTER_MS = 30 * 60_000
const DAYS = 9000
const RETRY_MS = 60_000 // a series without an answer (no network, quota): asked again, then less and less often

const states = new Map<string, SeriesState>()
const askedAt = new Map<string, number>() // last time fresh values were asked, this session
const listeners = new Set<() => void>()
let snapshot: Record<string, SeriesState> = {}
let queue: string[] = []
let running = false
const failed = new Set<string>()
let retry: number | null = null
let wait = RETRY_MS

type Answer = Extract<OnchainSeriesResponse, { ok: true }>
// What to show after an answer: the points already here when it says they are the same
const loaded = (res: Answer, held?: Loaded): Loaded | undefined => {
  const { fetchedAt, stale } = res
  if (res.same) return held && { ...held, fetchedAt, stale }
  return { points: res.points, fetchedAt, stale, tag: res.tag }
}

const SHOW_MS = 100 // a tab asks for 20 to 45 series, most known at once: shown together
let showing: number | null = null
const show = (): void => {
  if (showing !== null) window.clearTimeout(showing)
  showing = null
  snapshot = Object.fromEntries(states)
  listeners.forEach((l) => l())
}
const emit = (): void => {
  showing ??= window.setTimeout(show, SHOW_MS)
}
const put = (id: string, st: SeriesState): void => {
  states.set(id, st)
  emit()
}

async function pump(): Promise<void> {
  if (running) return
  running = true
  try {
    while (queue.length > 0 && isOnline()) {
      const id = queue.shift() as string
      const had = states.get(id)
      put(id, had?.data ? { ...had, updating: true } : { status: 'loading' })
      const res = await window.api.onchain
        .series(id, DAYS, false, had?.data?.tag)
        .catch((e: unknown) => ({
          ok: false as const,
          error: errorText(e)
        }))
      if (res.ok) askedAt.set(id, Date.now())
      else failed.add(id) // waiting for the quota too: another source may complete it meanwhile
      const prev = states.get(id)
      if (res.ok) put(id, { status: 'ok', data: loaded(res, had?.data) })
      else if (prev?.data) put(id, { status: 'ok', data: { ...prev.data, stale: true } })
      else put(id, { status: 'queued' in res && res.queued ? 'quota' : 'error', error: res.error })
    }
  } finally {
    running = false
  }
  if (failed.size === 0) wait = RETRY_MS
  else if (retry === null) {
    retry = window.setTimeout(askFailed, wait)
    wait = Math.min(wait * 2, REFRESH_AFTER_MS)
  }
}

// Nothing on screen: not asked now, the panel asks for them when it opens
function askFailed(): void {
  if (retry !== null) window.clearTimeout(retry)
  retry = null
  const ids = [...failed]
  failed.clear()
  if (ids.length > 0 && listeners.size > 0) requestSeries(ids)
}
window.addEventListener('online', askFailed) // the computer has its network back

onOnline(() => void pump()) // back online: the series still waiting

// Shows what is stored for `ids`, then puts them first in the queue of fresh values (force: even if asked lately)
export function requestSeries(ids: string[], force = false): void {
  const unseen = ids.filter((id) => !states.has(id))
  void Promise.all(
    unseen.map(async (id) => {
      states.set(id, { status: 'queued' })
      const res = await window.api.onchain.series(id, DAYS, true).catch(() => null)
      if (res?.ok)
        states.set(id, {
          status: 'ok',
          data: loaded(res),
          updating: res.due === true && isOnline()
        })
      else if (res && !res.ok && res.queued) states.set(id, { status: 'quota', error: res.error })
    })
  ).then(() => {
    show()
    const now = Date.now()
    const want = ids.filter((id) => force || now - (askedAt.get(id) ?? 0) > REFRESH_AFTER_MS)
    queue = [...want, ...queue.filter((id) => !want.includes(id))]
    void pump()
  })
}

function subscribe(l: () => void): () => void {
  listeners.add(l)
  return () => {
    listeners.delete(l)
  }
}

export function useSeries(ids: string[]): Record<string, SeriesState> {
  const key = ids.join(',')
  useVisibleInterval(
    useCallback(() => key && requestSeries(key.split(',')), [key]),
    REFRESH_AFTER_MS + 60_000
  )
  return useSyncExternalStore(subscribe, () => snapshot)
}

// Series being downloaded right now (the panel says how many)
export const busyCount = (all: Record<string, SeriesState>): number =>
  Object.values(all).filter((s) => s.updating || s.status === 'loading').length
