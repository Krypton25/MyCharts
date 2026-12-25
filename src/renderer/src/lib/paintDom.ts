// Draws HTML laid over the chart (legend, D / S / E and C marks, countdown) on a canvas, for the image of the chart:
// backgrounds, borders, texts and pictures (symbol logo), read where the browser placed them. Only what those boxes use is supported.

interface DomPaint {
  origin: DOMRect // the box of the chart: its top left corner is 0, 0 on the canvas (already scaled to CSS pixels)
  skip: string // selector of what stays out (buttons, icons)
  dy?: number // moves everything down by this much
}

const isClear = (color: string): boolean =>
  color === 'transparent' || /^rgba\(.*, 0\)$|\/ 0\)$/.test(color)

// Words with their place: a text wrapped on two lines, or with collapsed spaces, comes out as on screen
function paintText(ctx: CanvasRenderingContext2D, node: Text, x0: number, y0: number): void {
  const range = document.createRange()
  for (const word of node.data.matchAll(/\S+/g)) {
    range.setStart(node, word.index)
    range.setEnd(node, word.index + word[0].length)
    const r = range.getBoundingClientRect()
    if (r.width === 0) continue
    const m = ctx.measureText(word[0])
    const middle = (m.fontBoundingBoxAscent - m.fontBoundingBoxDescent) / 2
    ctx.fillText(word[0], r.left + x0, r.top + r.height / 2 + middle + y0)
  }
}

function paintElement(ctx: CanvasRenderingContext2D, el: Element, opt: DomPaint, dx: number): void {
  if (el instanceof SVGElement || el.matches(opt.skip)) return
  const cs = getComputedStyle(el)
  if (cs.display === 'none' || cs.visibility === 'hidden' || cs.opacity === '0') return
  const x0 = dx - opt.origin.left
  const y0 = (opt.dy ?? 0) - opt.origin.top
  const zoom = el.currentCSSZoom ?? 1
  const r = el.getBoundingClientRect()
  // The buttons at both ends of a legend line are left out: the line closes up over their room
  const icons = el.querySelector(':scope > .legend-icons')
  const next = icons?.nextElementSibling
  const cut =
    icons && next ? next.getBoundingClientRect().left - icons.getBoundingClientRect().left : 0
  const kept = icons ? Array.from(el.children).filter((c) => !c.matches(opt.skip)) : []
  const right =
    kept.length > 0
      ? Math.max(...kept.map((c) => c.getBoundingClientRect().right)) +
        parseFloat(cs.paddingRight) * zoom
      : r.right
  const width = Math.min(r.right, right) - r.left - cut

  ctx.save()
  ctx.globalAlpha *= Number(cs.opacity)
  const border = cs.borderTopStyle === 'none' ? 0 : parseFloat(cs.borderTopWidth) * zoom
  const box = (inset: number): void => {
    ctx.beginPath()
    ctx.roundRect(
      r.left + x0 + inset,
      r.top + y0 + inset,
      Math.max(0, width - 2 * inset),
      Math.max(0, r.height - 2 * inset),
      cs.borderTopLeftRadius.endsWith('%')
        ? (Math.min(width, r.height) * parseFloat(cs.borderTopLeftRadius)) / 100
        : parseFloat(cs.borderTopLeftRadius) * zoom
    )
  }
  if (width > 0 && !isClear(cs.backgroundColor)) {
    ctx.fillStyle = cs.backgroundColor
    box(0)
    ctx.fill()
  }
  if (width > 0 && border > 0 && !isClear(cs.borderTopColor)) {
    ctx.strokeStyle = cs.borderTopColor
    ctx.lineWidth = border
    if (cs.borderTopStyle === 'dashed') ctx.setLineDash([border * 2, border * 1.5])
    box(border / 2)
    ctx.stroke()
  }
  if (el instanceof HTMLImageElement && el.complete && el.naturalWidth > 0) {
    const pad = parseFloat(cs.paddingTop) * zoom
    const fit = Math.min(
      (r.width - 2 * pad) / el.naturalWidth,
      (r.height - 2 * pad) / el.naturalHeight
    )
    const w = el.naturalWidth * fit
    const h = el.naturalHeight * fit
    box(0)
    ctx.clip()
    ctx.drawImage(el, r.left + x0 + (r.width - w) / 2, r.top + y0 + (r.height - h) / 2, w, h)
  }
  for (const child of el.childNodes) {
    if (child instanceof Text) {
      ctx.fillStyle = cs.color
      ctx.font = `${cs.fontStyle} ${cs.fontWeight} ${parseFloat(cs.fontSize) * zoom}px ${cs.fontFamily}`
      paintText(ctx, child, x0 - cut, y0)
    } else if (child instanceof Element) paintElement(ctx, child, opt, dx - cut)
  }
  ctx.restore()
}

export const paintDom = (ctx: CanvasRenderingContext2D, el: Element, opt: DomPaint): void =>
  paintElement(ctx, el, opt, 0)
