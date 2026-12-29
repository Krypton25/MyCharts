// Height of the tab bar (px), which is also the title bar of the window: its border is dragged (TabBar.tsx) and the
// main process sizes the buttons of the system to match.
export const TAB_BAR_H = 34
export const PHONE_TAB_BAR_H = 32
export const MIN_TAB_BAR_H = 26
export const MAX_TAB_BAR_H = 64

export const sanitizeBarHeight = (raw: unknown): number | null =>
  typeof raw === 'number' && Number.isFinite(raw)
    ? Math.round(Math.min(MAX_TAB_BAR_H, Math.max(MIN_TAB_BAR_H, raw)))
    : null
