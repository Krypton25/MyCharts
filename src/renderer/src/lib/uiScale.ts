import { useEffect } from 'react'
import { usePref } from './usePref'

// Size of the interface parts, in % (100 = normal). Saved in the profile. Applied with the CSS `zoom` of the part
// (main.css reads the variables below), so the chart itself is never scaled.
export interface UiScale {
  bars: number // top bar, tool bars and side buttons (icons, buttons)
  panels: number // side panels (watchlist, news, on-chain…)
  legend: number // legend on the chart (name, OHLC, indicators)
}
export const DEFAULT_SCALE: UiScale = { bars: 100, panels: 100, legend: 100 }
export const SCALE_MIN = 50
export const SCALE_MAX = 200

const clamp = (v: unknown, fallback: number): number =>
  typeof v === 'number' && Number.isFinite(v)
    ? Math.min(SCALE_MAX, Math.max(SCALE_MIN, Math.round(v)))
    : fallback

export function sanitizeScale(raw: unknown): UiScale {
  const x = (typeof raw === 'object' && raw !== null ? raw : {}) as Record<string, unknown>
  return { bars: clamp(x.bars, 100), panels: clamp(x.panels, 100), legend: clamp(x.legend, 100) }
}

export function useUiScale(): [UiScale, (patch: Partial<UiScale>) => void] {
  const [raw, setRaw] = usePref<UiScale>('uiScale', DEFAULT_SCALE)
  const scale = sanitizeScale(raw)
  useEffect(() => {
    const s = document.documentElement.style
    s.setProperty('--zoom-bars', String(scale.bars / 100))
    s.setProperty('--zoom-panels', String(scale.panels / 100))
    s.setProperty('--zoom-legend', String(scale.legend / 100))
  }, [scale.bars, scale.panels, scale.legend])
  return [scale, (patch) => setRaw(sanitizeScale({ ...scale, ...patch }))]
}
