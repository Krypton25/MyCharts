import { useEffect, useRef, useState } from 'react'
import { isOnline, useOnline } from '../lib/online'
import { usePref } from '../lib/usePref'
import { t } from '../i18n'
import InfoDot from './InfoDot'
import { autoEntries, prefetchOnchain, prefetchQuotes, type Progress } from '../lib/autoQuotes'
import { prefetchOverview } from '../lib/overviewData'
import { prefetchMacro } from '../lib/macroPrefetch'
import { prefetchCalendar } from '../lib/calendarData'
import {
  REFRESH_BACKGROUND,
  MIN_BACKGROUND_SEC,
  isRefreshDue,
  isRefreshRate,
  periodSeconds,
  type RefreshRate
} from '../../../shared/refresh'

// Settings key of the background refresh ('off' or a refresh rate; open / close of the market by default)
export const BACKGROUND_PREFETCH = 'prefetchRate'
export const BACKGROUND_RATES = REFRESH_BACKGROUND
// Settings key of the launch popup: ask (default), build at every launch without asking, or never show it
export const PREBUILD_MODE = 'prebuildMode'
export type PrebuildMode = 'ask' | 'always' | 'never'
// Settings key of the parts of the build (launch and background), all on by default; false = left out
export const PREBUILD_PARTS = 'prebuildParts'
export const PREBUILD_PART_IDS = ['quotes', 'overview', 'calendar', 'onchain', 'macro'] as const
export type PrebuildPart = (typeof PREBUILD_PART_IDS)[number]
export type PrebuildParts = Partial<Record<PrebuildPart, boolean>>
export const partOn = (parts: PrebuildParts | null | undefined, id: PrebuildPart): boolean =>
  !parts || typeof parts !== 'object' || parts[id] !== false

// The symbols of the personal watchlists and of the open charts, read from the saved profile: they come first in
// the queue. Anything that cannot be read is simply left out of the priority (the order then stays as it was).
async function priorityKeys(): Promise<Set<string>> {
  const out = new Set<string>()
  try {
    const res = await window.api.prefs.get()
    if (!res.ok) return out
    const prefs = res.prefs as Record<string, unknown>
    const wl = prefs.watchlists as
      { lists?: { items?: { providerId?: string; symbol?: string }[] }[] } | undefined
    for (const l of wl?.lists ?? []) {
      for (const it of l.items ?? []) {
        if (it?.providerId && it?.symbol) out.add(`${it.providerId}|${it.symbol}`)
      }
    }
    const ws = prefs.workspace as
      { tabs?: { layout?: { cells?: { providerId?: string; symbol?: string }[] } }[] } | undefined
    for (const tb of ws?.tabs ?? []) {
      for (const c of tb.layout?.cells ?? []) {
        if (c?.providerId && c?.symbol) out.add(`${c.providerId}|${c.symbol}`)
      }
    }
  } catch {
    /* no priority, the plain order */
  }
  return out
}

const STAGE_TEXT = {
  quotes: 'prebuildBusyQuotes',
  overview: 'prebuildBusyOverview',
  calendar: 'prebuildBusyCalendar',
  onchain: 'prebuildBusyOnchain',
  macro: 'prebuildBusyMacro'
} as const

// Short name of each step, in the list under the bar
const STEP_TEXT = {
  quotes: 'prebuildStepQuotes',
  overview: 'prebuildStepOverview',
  calendar: 'prebuildStepCalendar',
  onchain: 'prebuildStepOnchain',
  macro: 'prebuildStepMacro'
} as const

let priority: Set<string> | null = null
let launchHandled = false // the banner is shown once per launch of the program (not once per window or profile)
let busy = false // a fetch is running: the other one waits

type Stage = PrebuildPart

// Every launch: the prices of the Auto watchlists, then the on-chain and market series, are brought up to date with a
// progress bar, so the lists and the ₿ panel open full and instantly. Skipping is fine: they then load when opened.
function PrebuildBanner(): React.JSX.Element | null {
  const [dismissed, setDismissed] = useState(launchHandled)
  const [sectionPrefs] = usePref<Record<string, boolean>>('autoSections', {})
  const [started, setStarted] = useState(false)
  const [modeRaw] = usePref<PrebuildMode>(PREBUILD_MODE, 'ask')
  const [parts] = usePref<PrebuildParts>(PREBUILD_PARTS, {})
  const mode: PrebuildMode = modeRaw === 'always' || modeRaw === 'never' ? modeRaw : 'ask'
  const autoRan = useRef(false)
  const online = useOnline() // a build asked for offline would end at once, as if it were done
  const [stage, setStage] = useState<Stage>('quotes')
  const [progress, setProgress] = useState<Progress>({ n: 0, total: 0, source: '' })
  const [steps, setSteps] = useState<Stage[]>([]) // the parts this build runs, in order
  const peakRef = useRef(0) // the overall bar never goes back
  const stopRef = useRef(false)
  const runRef = useRef<() => Promise<void>>(async () => undefined)
  const [ready, setReady] = useState(false) // the saved preferences arrive a moment after the first render
  const [small, setSmall] = useState(false) // reduced to one line with the progress
  const [hidden, setHidden] = useState(false) // dismissed: a running build goes on without the banner

  useEffect(() => {
    const id = window.setTimeout(() => setReady(true), 1500)
    return () => {
      window.clearTimeout(id)
      stopRef.current = true
    }
  }, [])

  useEffect(() => {
    if (!ready || dismissed || autoRan.current || busy) return
    if (mode === 'never' || PREBUILD_PART_IDS.every((p) => !partOn(parts, p))) {
      launchHandled = true
      setDismissed(true)
    } else if (mode === 'always' && online) {
      autoRan.current = true
      void runRef.current()
    }
  }, [ready, dismissed, mode, parts, online])

  if (dismissed || !ready || hidden) return null

  const finish = (): void => {
    launchHandled = true
    setDismissed(true)
  }

  const withPriority = (entries: { providerId: string; symbol: string }[]): typeof entries => {
    const keys = priority
    if (!keys || keys.size === 0) return entries
    const first = entries.filter((e) => keys.has(`${e.providerId}|${e.symbol}`))
    return first.length === 0
      ? entries
      : [...first, ...entries.filter((e) => !keys.has(`${e.providerId}|${e.symbol}`))]
  }

  const run = async (): Promise<void> => {
    stopRef.current = false
    busy = true
    setStarted(true)
    setSteps(PREBUILD_PART_IDS.filter((p) => partOn(parts, p)))
    peakRef.current = 0
    priority = await priorityKeys()
    const stopped = (): boolean => stopRef.current
    try {
      if (partOn(parts, 'quotes')) {
        setStage('quotes')
        setProgress({ n: 0, total: 0, source: '' })
        // Order of the queue: what the user is looking at first (the personal lists and the charts), then the Auto
        // lists. A slow source at the end of the queue then no longer holds up the tickers that are on screen.
        await prefetchQuotes(withPriority(autoEntries(sectionPrefs)), {
          maxAgeSec: 3600,
          onProgress: setProgress,
          stopped,
          batch: 'prebuild'
        })
      }
      if (stopped()) return
      if (partOn(parts, 'overview')) {
        setStage('overview')
        setProgress({ n: 0, total: 0, source: '' })
        await prefetchOverview({ onProgress: setProgress, stopped })
      }
      if (stopped()) return
      if (partOn(parts, 'calendar')) {
        setStage('calendar')
        setProgress({ n: 0, total: 0, source: '' })
        await prefetchCalendar({ onProgress: setProgress, stopped })
      }
      if (stopped()) return
      if (partOn(parts, 'onchain')) {
        setStage('onchain')
        setProgress({ n: 0, total: 0, source: '' })
        await prefetchOnchain({ onProgress: setProgress, stopped })
      }
      if (stopped()) return
      if (partOn(parts, 'macro')) {
        setStage('macro')
        setProgress({ n: 0, total: 0, source: '' })
        await prefetchMacro({ onProgress: setProgress, stopped })
      }
    } finally {
      busy = false
    }
    if (!stopRef.current) finish()
  }

  runRef.current = run

  // One bar from 0 to 100 % over every step: each step is an equal share, filled by its own progress
  const stepIndex = Math.max(0, steps.indexOf(stage))
  const stepShare = progress.total ? Math.min(1, progress.n / progress.total) : 0
  const overall = steps.length ? ((stepIndex + stepShare) / steps.length) * 100 : 0
  peakRef.current = Math.max(peakRef.current, overall)
  const pct = Math.round(peakRef.current)
  const head = (
    <span className="prebuild-head">
      <b>{t('prebuildTitle')}</b>
      <InfoDot text={t('prebuildDefaultTip')} />
      {small && started && <span className="wl-hint small">{pct}%</span>}
      <button
        className="prebuild-win"
        title={t(small ? 'prebuildExpand' : 'prebuildReduce')}
        onClick={() => setSmall(!small)}
      >
        {small ? '▴' : '▾'}
      </button>
      {started && (
        <button className="prebuild-win" title={t('prebuildHide')} onClick={() => setHidden(true)}>
          ×
        </button>
      )}
    </span>
  )
  if (small)
    return (
      <div className="prebuild small" data-settings="database">
        {head}
      </div>
    )

  return (
    <div className="prebuild" data-settings="database">
      {head}
      <span className="wl-hint small">
        {started ? t(STAGE_TEXT[stage]).replace('{s}', progress.source || '…') : t('prebuildAbout')}
      </span>
      {started && (
        <div className="prebuild-bar" title={`${pct}%`}>
          <div style={{ width: `${pct}%` }} />
        </div>
      )}
      {started && steps.length > 0 && (
        <ol className="prebuild-steps">
          {steps.map((st, i) => {
            const state = i < stepIndex ? 'done' : i === stepIndex ? 'now' : 'todo'
            return (
              <li key={st} className={state}>
                <span className="prebuild-step-mark">
                  {state === 'done' ? '✓' : state === 'now' ? '▸' : '·'}
                </span>
                {t(STEP_TEXT[st])}
                {state === 'now' && progress.total > 0 && (
                  <span className="prebuild-step-count">
                    {progress.n}/{progress.total}
                  </span>
                )}
              </li>
            )
          })}
        </ol>
      )}
      <span className="prebuild-actions">
        {!started && (
          <button
            className="pill on"
            disabled={!online}
            title={online ? undefined : t('offlineNote')}
            onClick={() => void run()}
          >
            {t('prebuildGo')}
          </button>
        )}
        <button
          className="pill"
          onClick={() => {
            stopRef.current = true
            void window.api.cancelQuotes('prebuild') // the main process drops what is still queued
            finish()
          }}
        >
          {started ? t('prebuildStop') : t('prebuildSkip')}
        </button>
      </span>
    </div>
  )
}

// Background refresh: keeps the local copy of the Auto lists (and the ₿ data) up to date by itself, at the rate
// chosen in Settings, even when the window is closed to the tray. It starts counting from the launch.
export function useBackgroundPrefetch(): void {
  const [raw] = usePref<RefreshRate | 'off'>(BACKGROUND_PREFETCH, 'openclose')
  const [sectionPrefs] = usePref<Record<string, boolean>>('autoSections', {})
  const prefsRef = useRef(sectionPrefs)
  prefsRef.current = sectionPrefs
  const [parts] = usePref<PrebuildParts>(PREBUILD_PARTS, {})
  const partsRef = useRef(parts)
  partsRef.current = parts
  // an older, faster choice (1, 5, 15 minutes) is raised to one hour
  const rate: RefreshRate | 'off' =
    raw === 'off'
      ? 'off'
      : isRefreshRate(raw)
        ? typeof raw === 'number'
          ? Math.max(MIN_BACKGROUND_SEC, raw)
          : raw === 'live'
            ? MIN_BACKGROUND_SEC
            : raw
        : 'openclose'

  useEffect(() => {
    if (rate === 'off') return
    const last: Record<string, number> = {}
    const start = Date.now()
    let alive = true
    const tick = (): void => {
      if (busy || !alive || !isOnline()) return
      const now = Date.now()
      const on = (p: PrebuildPart): boolean => partOn(partsRef.current, p)
      const entries = on('quotes') ? autoEntries(prefsRef.current) : []
      const dueSources = new Set<string>()
      for (const e of entries) {
        if (isRefreshDue(rate, e.providerId, last[e.providerId] ?? start, now))
          dueSources.add(e.providerId)
      }
      // the parts that are not a list of prices follow the clock of their markets: crypto for ₿, stocks for the rest
      const dueParts = (
        [
          ['onchain', 'binance'],
          ['overview', 'equities'],
          ['calendar', 'equities'],
          ['macro', 'equities']
        ] as const
      ).filter(([p, clock]) => on(p) && isRefreshDue(rate, clock, last[`part:${p}`] ?? start, now))
      if (dueSources.size === 0 && dueParts.length === 0) return
      busy = true
      for (const p of dueSources) last[p] = now
      for (const [p] of dueParts) last[`part:${p}`] = now
      const due = entries.filter((e) => dueSources.has(e.providerId))
      const maxAge = Math.max(
        1800,
        Math.floor((periodSeconds(rate, [...dueSources][0] ?? 'equities') ?? 3600) / 2)
      )
      const stopped = (): boolean => !alive
      const has = (p: PrebuildPart): boolean => dueParts.some(([x]) => x === p)
      void (async () => {
        try {
          if (due.length > 0) await prefetchQuotes(due, { maxAgeSec: maxAge, stopped })
          if (alive && isOnline() && has('onchain')) await prefetchOnchain({ stopped })
          if (alive && isOnline() && has('overview')) await prefetchOverview({ stopped })
          if (alive && isOnline() && has('calendar')) await prefetchCalendar({ stopped })
          if (alive && isOnline() && has('macro')) await prefetchMacro({ stopped })
        } finally {
          busy = false
        }
      })()
    }
    const id = window.setInterval(tick, 60_000)
    return () => {
      alive = false
      window.clearInterval(id)
    }
  }, [rate])
}

export default PrebuildBanner
