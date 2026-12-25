// Ref callback for a hover tip centred on its column (left: 50% + translate): when the centred tip would cross the
// left or right edge of the chart it belongs to (`within`), it slides sideways just enough to stay inside.
export const clampTip =
  (within: string) =>
  (el: HTMLElement | null): void => {
    const box = el?.closest(within)
    if (!el || !box) return
    el.style.marginLeft = '0px'
    const b = box.getBoundingClientRect()
    const r = el.getBoundingClientRect()
    const shift = r.left < b.left ? b.left - r.left : r.right > b.right ? b.right - r.right : 0
    el.style.marginLeft = `${shift}px`
  }

export const chartTip = clampTip('.td-eps-chart')
