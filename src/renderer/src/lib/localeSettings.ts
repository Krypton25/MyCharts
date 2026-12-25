import { useSyncExternalStore } from 'react'

// Language and time zone used everywhere dates and numbers are written.
// "system" = what Windows says, which is the default: nothing to set up for most people.
export const SYSTEM = 'system'

export interface LocaleSettings {
  locale: string // BCP-47 tag, or SYSTEM
  timeZone: string // IANA zone, SYSTEM, or 'UTC'
}

const DEFAULTS: LocaleSettings = { locale: SYSTEM, timeZone: SYSTEM }
let current: LocaleSettings = DEFAULTS
const listeners = new Set<() => void>()

export const systemLocale = (): string => {
  try {
    return new Intl.DateTimeFormat().resolvedOptions().locale || navigator.language || 'en-US'
  } catch {
    return 'en-US'
  }
}

export const systemTimeZone = (): string => {
  try {
    return new Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC'
  } catch {
    return 'UTC'
  }
}

export const resolvedLocale = (): string =>
  current.locale === SYSTEM ? systemLocale() : current.locale
export const resolvedTimeZone = (): string =>
  current.timeZone === SYSTEM ? systemTimeZone() : current.timeZone

// Zones offered in the settings: every one the runtime knows, otherwise a short list
export function timeZoneChoices(): string[] {
  const all = (Intl as unknown as { supportedValuesOf?: (k: string) => string[] }).supportedValuesOf
  const list = all
    ? all('timeZone')
    : [
        'UTC',
        'America/New_York',
        'America/Toronto',
        'America/Chicago',
        'America/Los_Angeles',
        'Europe/London',
        'Europe/Paris',
        'Europe/Zurich',
        'Asia/Tokyo',
        'Asia/Shanghai',
        'Asia/Singapore',
        'Australia/Sydney'
      ]
  return list.includes('UTC') ? list : ['UTC', ...list]
}

export const LOCALE_CHOICES = [
  'en-US',
  'en-GB',
  'en-CA',
  'fr-CA',
  'fr-FR',
  'de-DE',
  'es-ES',
  'it-IT',
  'pt-BR',
  'nl-NL',
  'sv-SE',
  'pl-PL',
  'ja-JP',
  'zh-CN',
  'ko-KR'
]

function sanitizeOne(raw: unknown, fallback: string): string {
  return typeof raw === 'string' && raw.length > 0 && raw.length < 64 ? raw : fallback
}

export function sanitizeLocaleSettings(raw: unknown): LocaleSettings {
  const x = (typeof raw === 'object' && raw !== null ? raw : {}) as Record<string, unknown>
  return { locale: sanitizeOne(x.locale, SYSTEM), timeZone: sanitizeOne(x.timeZone, SYSTEM) }
}

export function setLocaleSettings(next: LocaleSettings): void {
  current = next
  cache.clear()
  listeners.forEach((l) => l())
}

export function getLocaleSettings(): LocaleSettings {
  return current
}

// Changes the setting and saves it in the profile (used by the settings window and by the picker on the axis)
export function applyLocaleSettings(patch: Partial<LocaleSettings>): void {
  const next = sanitizeLocaleSettings({ ...current, ...patch })
  setLocaleSettings(next)
  void window.api.prefs.set({
    key: 'localeSettings',
    value: next.locale === SYSTEM && next.timeZone === SYSTEM ? undefined : next
  })
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

// Components that show dates re-render when the setting changes
export function useLocaleSettings(): LocaleSettings {
  return useSyncExternalStore(subscribe, getLocaleSettings)
}

// The app is in English everywhere: dates keep the order and conventions of the chosen region (fr-CA -> en-CA,
// fr-FR -> en-FR…) but the month and day names are English.
export function dateLocale(): string {
  const loc = resolvedLocale()
  if (loc.toLowerCase().startsWith('en')) return loc
  const region = loc.split('-')[1]
  const candidate = region ? `en-${region}` : 'en-US'
  try {
    return Intl.DateTimeFormat.supportedLocalesOf([candidate]).length > 0 ? candidate : 'en-US'
  } catch {
    return 'en-US'
  }
}

// Formatters are costly to build: one per set of options, dropped when the setting changes
const cache = new Map<string, Intl.DateTimeFormat>()
export function formatter(options: Intl.DateTimeFormatOptions, utc = false): Intl.DateTimeFormat {
  const key = (utc ? 'utc' : '') + JSON.stringify(options)
  let f = cache.get(key)
  if (!f) {
    f = new Intl.DateTimeFormat(dateLocale(), {
      timeZone: utc ? 'UTC' : resolvedTimeZone(),
      ...options
    })
    cache.set(key, f)
  }
  return f
}

// Short name of the zone in use, for the legend ("EST", "UTC+1"...)
export function zoneLabel(at = Date.now()): string {
  try {
    const parts = formatter({ timeZoneName: 'short' }).formatToParts(new Date(at))
    return parts.find((p) => p.type === 'timeZoneName')?.value ?? resolvedTimeZone()
  } catch {
    return resolvedTimeZone()
  }
}

// Wall-clock time "YYYY-MM-DDTHH:mm" (an <input type="datetime-local"> value) of a time, in the zone in use
const WALL = {
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23'
} as const
let wall: { zone: string; format: Intl.DateTimeFormat } | null = null // making one costs more than using it
const wallFormat = (zone: string): Intl.DateTimeFormat => {
  if (wall?.zone !== zone)
    wall = { zone, format: new Intl.DateTimeFormat('en-US', { ...WALL, timeZone: zone }) }
  return wall.format
}
const wallParts = (ms: number): Record<string, number> =>
  Object.fromEntries(
    wallFormat(resolvedTimeZone())
      .formatToParts(new Date(ms))
      .filter((p) => p.type !== 'literal')
      .map((p) => [p.type, Number(p.value)])
  )
const pad = (n: number): string => String(n).padStart(2, '0')
export function toZoneWall(timeSec: number): string {
  const p = wallParts(timeSec * 1000)
  return `${p.year}-${pad(p.month)}-${pad(p.day)}T${pad(p.hour)}:${pad(p.minute)}`
}

// The day of an instant in the zone in use: "YYYY-MM-DD"
export const zoneDay = (ms: number): string => toZoneWall(ms / 1000).slice(0, 10)

// The time (seconds, UTC) of a wall-clock "YYYY-MM-DDTHH:mm" in the zone in use; null when it cannot be read
export function fromZoneWall(wall: string): number | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})/.exec(wall)
  if (!m) return null
  const asUtc = Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4], +m[5])
  const offsetAt = (ms: number): number => {
    const p = wallParts(ms)
    return Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute) - Math.floor(ms / 60000) * 60000
  }
  const first = asUtc - offsetAt(asUtc)
  const ms = asUtc - offsetAt(first) // second pass: right across a change of daylight saving time
  return Number.isFinite(ms) ? Math.round(ms / 1000) : null
}
