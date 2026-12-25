import type { IChartApi } from 'lightweight-charts'
import { CHART_COLORS, type ThemeName } from './chartTheme'
import { paintDom } from './paintDom'

// Image of a chart with its axes (camera button of the top bar). The chart library draws its own copy of its canvases;
// what the app lays over them in HTML (legend, event marks, countdown) is painted on that copy. Nothing on screen
// moves: panes left out are cut from the copy, and the indicators of the price pane are hidden and shown again
// within one task, before the browser paints.

export interface CaptureOptions {
  legend: boolean
  panes: boolean // the indicator panes under the price
  indicators: boolean // the indicators drawn on the price pane
}

export const CAPTURE_DEFAULTS: CaptureOptions = { legend: true, panes: true, indicators: true }

export function sanitizeCapture(raw: unknown): CaptureOptions {
  const x = (typeof raw === 'object' && raw !== null ? raw : {}) as Record<string, unknown>
  return {
    legend: x.legend !== false,
    panes: x.panes !== false,
    indicators: x.indicators !== false
  }
}

export interface ChartImage {
  canvas: HTMLCanvasElement
  name: string // for the file: symbol and timeframe
}

// The active chart answers the button
type Capturer = (options: CaptureOptions) => Promise<ChartImage | null>
let active: Capturer | null = null

export function registerCapturer(fn: Capturer): () => void {
  active = fn
  return () => {
    if (active === fn) active = null
  }
}

export const captureChart = async (options: CaptureOptions): Promise<ChartImage | null> =>
  active ? active(options) : null

// Taking a picture lays the chart out again: a price axis left too wide by a former symbol gets thinner, and what the app
// lays over the chart (countdown, event marks) was painted beside its place. Done once for nothing, then two frames for
// the overlays to follow the new width of the axis (`onAxis`).
const SETTLE_MS = 150 // no frame in a window that is not displayed
export function settleLayout(chart: IChartApi, onAxis: (width: number) => void): Promise<void> {
  chart.takeScreenshot(true, false)
  onAxis(chart.priceScale('right').width())
  return new Promise((resolve) => {
    window.setTimeout(resolve, SETTLE_MS)
    window.requestAnimationFrame(() => window.requestAnimationFrame(() => resolve()))
  })
}

interface CaptureRequest {
  chart: IChartApi
  root: HTMLElement // the box holding the chart and the HTML over it
  options: CaptureOptions
  theme: ThemeName
  title: string // symbol, name and timeframe: always written
  titleInLegend: boolean // the legend shows it (Settings > Appearance > Status line)
  enlarged: boolean // an indicator pane takes the whole chart: there is no price pane to keep alone
  hideIndicators: () => () => void // hides those of the price pane, returns what shows them again
  priceY: () => number | null // height of the last price
}

const TITLE_X = 12
const TITLE_Y = 8
const TITLE_H = 20

function paintTitle(ctx: CanvasRenderingContext2D, title: string, theme: ThemeName): void {
  const c = CHART_COLORS[theme]
  ctx.save()
  ctx.font = `600 13px ${getComputedStyle(document.body).fontFamily}`
  ctx.textBaseline = 'middle'
  ctx.globalAlpha = 0.85
  ctx.fillStyle = c.background
  ctx.fillRect(TITLE_X - 6, TITLE_Y - 2, ctx.measureText(title).width + 12, TITLE_H)
  ctx.globalAlpha = 1
  ctx.fillStyle = c.text
  ctx.fillText(title, TITLE_X, TITLE_Y - 2 + TITLE_H / 2)
  ctx.restore()
}

// Kept out of the picture: what is only there to be clicked
const LEGEND_SKIP = 'button, .legend-icons, .legend-perf, .axis-menu, .off'

export function drawChartImage(req: CaptureRequest): HTMLCanvasElement {
  const { chart, root, options, theme } = req
  const before = req.priceY()
  const restore = options.indicators ? null : req.hideIndicators()
  let shot: HTMLCanvasElement
  let after: number | null
  try {
    shot = chart.takeScreenshot(true, false)
    after = req.priceY()
  } finally {
    restore?.()
  }
  const origin = root.getBoundingClientRect()
  const ratio = shot.width / origin.width
  const priceOnly = !options.panes && !req.enlarged && chart.panes().length > 1
  const paneH = Math.round(chart.paneSize(0).height * ratio)
  const axisH = Math.round(chart.timeScale().height() * ratio)

  const out = document.createElement('canvas')
  out.width = shot.width
  out.height = priceOnly ? paneH + axisH : shot.height
  const ctx = out.getContext('2d')
  if (!ctx) return shot
  ctx.fillStyle = CHART_COLORS[theme].background
  ctx.fillRect(0, 0, out.width, out.height)
  if (priceOnly) {
    ctx.drawImage(shot, 0, 0, shot.width, paneH, 0, 0, shot.width, paneH)
    ctx.drawImage(shot, 0, shot.height - axisH, shot.width, axisH, 0, paneH, shot.width, axisH)
  } else ctx.drawImage(shot, 0, 0)

  ctx.scale(ratio, ratio)
  // Each box is cut at its own edges, and at the bottom of the price pane when it is alone
  const paint = (selector: string, skip: string, dy = 0, clip = true): void =>
    root.querySelectorAll(selector).forEach((el) => {
      const r = el.getBoundingClientRect()
      ctx.save()
      ctx.beginPath()
      ctx.rect(
        r.left - origin.left - (clip ? 8 : 0),
        clip ? r.top - origin.top + Math.min(0, dy) - 8 : 0,
        r.width + (clip ? 8 : 0),
        clip ? r.height + Math.abs(dy) + 16 : origin.height
      )
      ctx.clip()
      if (priceOnly) {
        ctx.beginPath()
        ctx.rect(0, 0, origin.width, paneH / ratio)
        ctx.clip()
      }
      paintDom(ctx, el, { origin, skip, dy })
      ctx.restore()
    })
  paint('.pane-cover', 'button')
  paint('.ev-strip', '.none', 0, false)
  paint('.price-tags-clip', 'button', before !== null && after !== null ? after - before : 0)
  const ownTitle = !options.legend || !req.titleInLegend
  if (options.legend) {
    const skip = LEGEND_SKIP + (options.indicators ? '' : ', [data-overlay]')
    paint('.legend:not(.legend-pane)', skip, ownTitle ? TITLE_H : 0)
    if (!priceOnly) paint('.legend-pane', skip)
  }
  if (ownTitle) paintTitle(ctx, req.title, theme)
  return out
}

const pad = (n: number): string => String(n).padStart(2, '0')

// AAPL_1d_2026-12-21_19-30.png
export function captureFileName(name: string, now = new Date()): string {
  const day = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`
  const clean = name.replace(/[^\p{L}\p{N}._-]+/gu, '-').replace(/^-+|-+$/g, '')
  return `${clean || 'chart'}_${day}_${pad(now.getHours())}-${pad(now.getMinutes())}.png`
}

export const toPng = (canvas: HTMLCanvasElement): Promise<Blob> =>
  new Promise((resolve, reject) =>
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('empty image'))), 'image/png')
  )
