const LEFT_AND_GAP = 12 + 8 // left of the legend (base.css), and a gap before the buttons

// Ref of the buttons at the top right of a chart: their cell holds the width left beside them (--head-room), so the
// title of the legend wraps before them instead of running underneath
export function keepHeadRoom(tools: HTMLDivElement | null): (() => void) | undefined {
  const cell = tools?.parentElement
  if (!tools || !cell) return undefined
  const ro = new ResizeObserver(() =>
    cell.style.setProperty('--head-room', `${tools.offsetLeft - LEFT_AND_GAP}px`)
  )
  ro.observe(tools)
  ro.observe(cell)
  return () => ro.disconnect()
}
