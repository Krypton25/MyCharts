// How the price axis reads: as prices, as a logarithmic scale, or in % from the first visible bar.
// TradingView's shortcuts are kept: Alt+L logarithmic, Alt+P percent, Alt+I invert.
export type PriceScaleKind = 'regular' | 'log' | 'percent'

export const PRICE_SCALE_KINDS: PriceScaleKind[] = ['regular', 'log', 'percent']

export function isPriceScaleKind(v: unknown): v is PriceScaleKind {
  return v === 'regular' || v === 'log' || v === 'percent'
}

// The scale a chart opens with: the user's, except that a series which makes no sense in log (an oscillator, a
// share, a flow around zero) opens in regular
export const scaleFor = (kind: PriceScaleKind, linear: boolean): PriceScaleKind =>
  linear && kind === 'log' ? 'regular' : kind

// A shortcut or the command palette changes the scale: the active chart takes the request when its scale is its own
// (such a series), otherwise nobody answers and the shared scale changes.
type ScaleChange = (current: PriceScaleKind) => PriceScaleKind
const takers = new Set<(change: ScaleChange) => void>()
export function requestScale(change: ScaleChange): boolean {
  takers.forEach((take) => take(change))
  return takers.size > 0
}
export function onScaleRequest(take: (change: ScaleChange) => void): () => void {
  takers.add(take)
  return () => {
    takers.delete(take)
  }
}

// Letter written on the button at the bottom of the axis: R(egular) -> L(og) -> % -> R
export const scaleShort = (kind: PriceScaleKind): string =>
  kind === 'log' ? 'L' : kind === 'percent' ? '%' : 'R'
