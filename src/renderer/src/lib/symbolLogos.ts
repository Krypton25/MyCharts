import { useEffect, useState } from 'react'
import { logoKey, logoTarget } from '../../../shared/logos'
import { symbolBadge } from './symbolBadge'
import { usePref } from './usePref'

// Symbol logos in the renderer: asked once per symbol to the main process (which keeps them on disk), then shared by
// every tab, watchlist row and chart of the window. A symbol without a logo shows its drawn badge.

const BADGE_AFTER_MS = 2_500 // a logo slower than this (long list: one search a second) lets the badge show meanwhile

const known = new Map<string, string | null>() // key -> data URL (null: the last answer was "no logo")
const pending = new Map<string, Promise<string | null>>()

function loadLogo(providerId: string, symbol: string, key: string): Promise<string | null> {
  const running = pending.get(key)
  if (running) return running
  const job = window.api
    .logo(providerId, symbol)
    .then((res) => (res.ok ? res.src : null))
    .catch(() => null)
    .then((src) => {
      known.set(key, src)
      return src
    })
    .finally(() => pending.delete(key))
  pending.set(key, job)
  return job
}

// The logo of a symbol, or its badge (data URLs). null while the logo is being looked for (nothing is drawn, then the
// right picture at once) and when `enabled` is false.
export function useSymbolLogo(providerId: string, symbol: string, enabled = true): string | null {
  const target = enabled ? logoTarget(providerId, symbol) : null
  const key = target ? logoKey(target) : null
  const [state, setState] = useState<{ key: string | null; src: string | null } | null>(null)
  useEffect(() => {
    // a "no logo" is asked again by the next view: it may come from a failure (the main process keeps the real answer)
    if (!key || known.get(key)) return
    let alive = true
    const show = (src: string | null): void => {
      if (alive) setState({ key, src })
    }
    const timer = window.setTimeout(() => show(null), BADGE_AFTER_MS)
    void loadLogo(providerId, symbol, key).then((src) => {
      window.clearTimeout(timer)
      show(src)
    })
    return () => {
      alive = false
      window.clearTimeout(timer)
    }
  }, [key, providerId, symbol])
  if (!enabled) return null
  if (!key) return symbolBadge(providerId, symbol)
  const answered = state?.key === key || known.has(key)
  const src = known.get(key) ?? (state?.key === key ? state.src : null)
  return src ?? (answered ? symbolBadge(providerId, symbol) : null)
}

// Where the logos are shown (Settings > Appearance; the tab title and the status line have their own options)
export interface LogoPrefs {
  watchlist: boolean
}
const DEFAULT_LOGO_PREFS: LogoPrefs = { watchlist: true }

export const sanitizeLogoPrefs = (raw: unknown): LogoPrefs => {
  const x = (typeof raw === 'object' && raw !== null ? raw : {}) as Record<string, unknown>
  return {
    watchlist: typeof x.watchlist === 'boolean' ? x.watchlist : DEFAULT_LOGO_PREFS.watchlist
  }
}

export function useLogoPrefs(): [LogoPrefs, (next: LogoPrefs) => void] {
  const [raw, setRaw] = usePref<unknown>('symbolLogos', DEFAULT_LOGO_PREFS)
  return [sanitizeLogoPrefs(raw), setRaw]
}
