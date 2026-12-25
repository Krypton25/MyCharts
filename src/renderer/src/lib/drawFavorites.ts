import { KINDS } from './drawingKinds'

// The favorite drawing tools (★ in the toolbar menus), in the order of the favorites bar: drawing kinds, and stamps
// (an emoji or icon) as "glyph:<stamp>"
export const FAVORITES_PREF = 'drawFavorites'
export const GLYPH_FAV = 'glyph:'
const MAX_GLYPH = 16

const isFavorite = (k: unknown): k is string =>
  typeof k === 'string' &&
  (k in KINDS ||
    (k.startsWith(GLYPH_FAV) &&
      k.length > GLYPH_FAV.length &&
      k.length <= GLYPH_FAV.length + MAX_GLYPH))

// What the bar shows, and what its shortcuts count: unknown entries are left out
export const cleanFavorites = (raw: unknown): string[] =>
  Array.isArray(raw) ? raw.filter(isFavorite) : []

// The keyboard reaches the first ten: digits 1 to 9, then 0 (commands fav:1 … fav:9, fav:0)
const KEYED = 10
export const favoriteDigit = (index: number): number | null =>
  index < KEYED ? (index + 1) % KEYED : null
export const favoriteAt = (list: string[], digit: number): string | undefined =>
  list[(digit + KEYED - 1) % KEYED]
