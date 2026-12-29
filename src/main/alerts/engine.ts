import { app } from 'electron'
import { isOnline } from '../netGate'
import { getProvider } from '../providers'
import { keyRev, syncEpoch } from '../sync'
import { checkAlert, type AlertSources, type Firing, type Minutes } from './checks'
import {
  loadMemories,
  memories,
  saveMemories,
  signatureOf,
  type Memory,
  type StateStore
} from './memory'
import { intervalSec, isTight, nextDelayMs } from './schedule'
import { sendWebhook } from './webhook'
import {
  alertTimeframes,
  hasTimeframes,
  MAX_ALERT_TARGETS,
  MAX_LOG,
  sanitizeAlertLog,
  sanitizeAlerts,
  type AlertDef,
  type AlertFiredEvent,
  type AlertLogEntry,
  type AlertRuntime
} from '../../shared/alerts'
import { newId } from '../../shared/newId'
import { isServed } from '../../shared/timeframes'
import type { Candle, Timeframe } from '../../shared/types'
import { asArray, asRecord, errorText } from '../../shared/values'

// Checks the alerts of the active profile in the main process (so it keeps working while the window is hidden).
// Nothing is requested when no alert is on: alerts are the only thing that makes requests by themselves.
// Each check keeps its own small memory (memory.ts): it starts at the first check without firing, so an alert never
// fires for something that happened before it existed.

export interface PrefStore extends StateStore {
  getPref: (key: string) => unknown
  setPref: (key: string, value: unknown) => void
}
type Notify = (e: AlertFiredEvent) => void

const TICK_MS = 5_000
const FIRST_BARS = 50
const MINUTES_KEPT = 900 // a longer sleep or outage: the latest bars only, with the price before it

// The alerts of the profile, read again when they changed (their scripts are long)
interface Listed extends AlertDef {
  sig: string
}
let listed: { key: string; alerts: Listed[] } = { key: '', alerts: [] }
let loadedFor = '' // opening of the profile the memories belong to
function alertsNow(store: PrefStore): Listed[] {
  const opened = syncEpoch()
  if (loadedFor !== opened) {
    loadedFor = opened
    loadMemories(store)
  }
  const key = `${opened}|${keyRev('alerts')}`
  if (listed.key !== key)
    listed = {
      key,
      alerts: sanitizeAlerts(store.getPref('alerts'))
        .filter((a) => a.enabled)
        .map((a) => ({ ...a, sig: signatureOf([a.condition, a.live ?? null]) }))
    }
  return listed.alerts
}

// false: nothing was told, the alert is gone (deleted, switched off, another profile opened while it was checked)
function fire(
  store: PrefStore,
  alert: AlertDef,
  { message, data }: Firing,
  notify: Notify
): boolean {
  const current = sanitizeAlerts(store.getPref('alerts'))
  if (!current.some((x) => x.id === alert.id && x.enabled)) return false
  const entry: AlertLogEntry = {
    id: newId(),
    alertId: alert.id,
    name: alert.name,
    providerId: alert.providerId,
    symbol: alert.symbol,
    timeframe: alert.timeframe,
    time: Date.now(),
    message
  }
  store.setPref(
    'alertLog',
    [entry, ...sanitizeAlertLog(store.getPref('alertLog'))].slice(0, MAX_LOG)
  )
  store.setPref(
    'alerts',
    current.map((x) =>
      x.id === alert.id
        ? { ...x, lastFiredAt: entry.time, enabled: alert.once ? false : x.enabled }
        : x
    )
  )
  notify({ entry, sound: alert.sound })
  if (alert.webhook)
    sendWebhook({
      id: entry.id,
      test: false,
      alert: alert.name,
      source: alert.providerId,
      symbol: alert.symbol,
      timeframe: alert.timeframe,
      time: entry.time,
      message,
      ...(data ? { data } : {})
    })
  return true
}

// The symbol × timeframe pairs one alert examines: its own symbol, or every ticker of its watchlist, on each of
// its timeframes. Each pair is checked as an alert of its own (own memory, own message). Timeframes the source of a
// symbol does not have are left out, unless none is left: the alert then says why it cannot fire. null: the watchlist
// is gone.
interface Target {
  key: string
  def: AlertDef
}
const canCheck = ({ def }: Target): boolean => {
  const served = getProvider(def.providerId)?.timeframes
  return !served || !hasTimeframes(def.condition) || isServed(def.timeframe, served)
}
function targetsOf(a: AlertDef, watchlists: unknown): Target[] | null {
  const list = a.watchlistId
    ? asArray(asRecord(watchlists).lists)
        .map(asRecord)
        .find((l) => l.id === a.watchlistId)
    : { items: [a] }
  if (!list) return null
  const pairs = asArray(list.items).flatMap((raw): string[] => {
    const { type, providerId, symbol } = asRecord(raw)
    return type === undefined && typeof providerId === 'string' && typeof symbol === 'string'
      ? [`${providerId}|${symbol}`]
      : []
  })
  const targets = [...new Set(pairs)].flatMap((pair) =>
    alertTimeframes(a).map((timeframe): Target => {
      const at = pair.indexOf('|')
      const def = { ...a, providerId: pair.slice(0, at), symbol: pair.slice(at + 1), timeframe }
      return { key: `${a.id}|${pair}|${timeframe}`, def }
    })
  )
  const possible = targets.filter(canCheck)
  return (possible.length > 0 ? possible : targets).slice(0, MAX_ALERT_TARGETS)
}

const missingLists = new Map<string, string>() // alert id -> error (its watchlist was deleted)
interface Planned extends Target {
  alert: Listed
  stretch: number // a source with tight limits and a long list: checked more slowly (20 pairs at the normal rate)
  m: Memory
}
function plan(store: PrefStore): Planned[] {
  const alerts = alertsNow(store)
  const watchlists = alerts.some((a) => a.watchlistId) ? store.getPref('watchlists') : undefined
  missingLists.clear()
  const planned = alerts.flatMap((alert): Planned[] => {
    const targets = targetsOf(alert, watchlists)
    if (!targets) missingLists.set(alert.id, 'The watchlist of this alert no longer exists')
    const several = (targets?.length ?? 0) > 1 || alert.watchlistId !== undefined
    return (targets ?? []).map(({ key, def }) => {
      const same = targets?.filter((t) => t.def.providerId === def.providerId).length ?? 1
      let m = memories.get(key)
      if (!m || m.sig !== alert.sig)
        memories.set(key, (m = { alertId: alert.id, sig: alert.sig, nextAt: 0 }))
      if (several) m.label = `${def.symbol} ${def.timeframe}`
      return { alert, key, def, m, stretch: isTight(def.providerId) ? Math.max(1, same / 20) : 1 }
    })
  })
  const live = new Set(planned.map((p) => p.key))
  for (const k of [...memories.keys()]) if (!live.has(k)) memories.delete(k)
  return planned
}

// The latest bars of each symbol the due alerts watch, asked once: from the oldest of their last checks
function minutesFor(due: Planned[]): Minutes {
  const asked = new Map<string, Promise<Candle[]>>()
  const keyOf = (a: AlertDef): string => `${a.providerId}|${a.symbol}`
  return (a) => {
    const key = keyOf(a)
    const known = asked.get(key)
    if (known) return known
    const provider = getProvider(a.providerId)
    if (!provider) return Promise.resolve([])
    const tf: Timeframe = provider.timeframes.includes('1m') ? '1m' : '1d'
    const seen = due.flatMap((p) => (keyOf(p.def) === key && p.m.bar ? [p.m.bar.time] : []))
    const step = tf === '1m' ? 60 : 86_400
    const since =
      seen.length > 0
        ? Math.max(Math.min(...seen), Math.floor(Date.now() / 1000) - MINUTES_KEPT * step)
        : undefined
    const answer = provider
      .getCandles(
        a.symbol,
        tf,
        since === undefined ? { maxCandles: FIRST_BARS } : { maxCandles: 1000, since }
      )
      .then((batch) => batch.candles)
    asked.set(key, answer)
    return answer
  }
}

// Two lanes: a script takes seconds, a price must not wait behind three hundred of them
const LANES = { price: false, script: true } as const
type Lane = keyof typeof LANES
const running = new Set<Lane>()

async function tick(
  lane: Lane,
  store: PrefStore,
  sources: AlertSources,
  notify: Notify
): Promise<void> {
  if (running.has(lane) || !isOnline()) return // Offline: no price is asked, the alerts wait
  running.add(lane)
  try {
    const now = Date.now()
    const due = plan(store).filter(
      (p) => p.m.nextAt <= now && hasTimeframes(p.def.condition) === LANES[lane]
    )
    const opened = syncEpoch()
    const minutes = minutesFor(due)
    const turnedOff = new Set<string>() // "once" alerts that fired during this round: their other pairs stop
    let fired = false
    for (const { alert, stretch, def, m } of due) {
      if (syncEpoch() !== opened) return // another profile
      if (turnedOff.has(alert.id)) continue
      try {
        const firing = await checkAlert(def, m, minutes, sources)
        m.error = undefined
        m.checkedAt = Date.now()
        m.nextAt = m.checkedAt + nextDelayMs(def, m.checkedAt, m.lastBar) * stretch
        if (!firing || syncEpoch() !== opened) continue
        const prefix = alertTimeframes(alert).length > 1 ? `${def.timeframe} · ` : ''
        fired = fire(store, def, { ...firing, message: prefix + firing.message }, notify) || fired
        if (alert.once) turnedOff.add(alert.id)
      } catch (e) {
        m.error = errorText(e)
        m.checkedAt = Date.now()
        m.nextAt = Date.now() + Math.max(60, intervalSec(def)) * 1000
        console.error('[alerts]', def.name, def.symbol, def.timeframe, m.error)
      }
    }
    if (due.length > 0) saveMemories(store, fired)
  } catch (e) {
    console.error('[alerts] round failed:', e)
  } finally {
    running.delete(lane)
  }
}

export function startAlertEngine(store: PrefStore, sources: AlertSources, notify: Notify): void {
  const round = (): void => {
    for (const lane of Object.keys(LANES) as Lane[]) void tick(lane, store, sources, notify)
  }
  setInterval(round, TICK_MS)
  setTimeout(round, 1500)
  app.on('before-quit', () => {
    if (loadedFor === syncEpoch()) saveMemories(store, true)
  })
}

// One state per alert: the pairs of a watchlist or multi-timeframe alert are summed up (first error shown)
export function alertRuntime(): Record<string, AlertRuntime> {
  const out: Record<string, AlertRuntime> = {}
  for (const m of memories.values()) {
    const r = (out[m.alertId] ??= { targets: 0, failing: 0 })
    r.targets = (r.targets ?? 0) + 1
    if (m.checkedAt !== undefined) r.checkedAt = Math.max(r.checkedAt ?? 0, m.checkedAt)
    if (m.error) {
      r.failing = (r.failing ?? 0) + 1
      r.error ??= m.label ? `${m.label}: ${m.error}` : m.error
    }
  }
  for (const [id, error] of missingLists) out[id] = { error }
  return out
}
