// Height of the part of the page that can be seen. On a phone, Firefox's address bar covers the bottom of
// window.innerHeight; the visual viewport leaves it out. Same value as innerHeight in the desktop window.
export const viewHeight = (): number =>
  Math.min(window.innerHeight, window.visualViewport?.height ?? Infinity)

// The icon bar of a phone: at the bottom, or on the right edge when the phone is held sideways
const phoneBar = (): { rect: DOMRect; side: boolean } | null => {
  const rect = document.querySelector('.phone-bar')?.getBoundingClientRect()
  return rect ? { rect, side: rect.height > rect.width } : null
}

// Lowest and rightmost points a floating box may reach: the visible page, and on a phone the edge of its icon bar (a
// menu slid under it could not be tapped)
export const viewBottom = (): number => {
  const bar = phoneBar()
  return Math.min(viewHeight(), bar && !bar.side ? bar.rect.top : Infinity)
}
export const viewRight = (): number => {
  const bar = phoneBar()
  return bar?.side ? bar.rect.left : window.innerWidth
}

// Bottom of the top bar: the windows of the chart area stay below it (the bar is drawn over that area, so a title bar
// slid under it could no longer be clicked or dragged)
export const viewTop = (): number =>
  document.querySelector('.topbar')?.getBoundingClientRect().bottom ?? 0
