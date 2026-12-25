import { IMAGE_WIDTH, MIN_TEXT_WIDTH, TEXT_FONT, TEXT_FONT_SIZE, TEXT_LINE } from './drawingKinds'

// Ctrl+V on a chart: what was copied elsewhere becomes a drawing (text box or picture) where the mouse is.

const MAX_IMAGE_SIDE = 1000 // pixels kept of a pasted picture (it is saved in the profile with the drawings)
const IMAGE_QUALITY = 0.85
const MAX_TEXT_WIDTH = 480
export const MAX_PASTE_TEXT = 2000

// The chart under the mouse, or else the one clicked last: the one a paste goes to
let target: { el: HTMLElement; x: number; y: number; over: boolean } | null = null

export function trackPasteTarget(el: HTMLElement, x: number, y: number, over: boolean): void {
  if (over || target?.el === el) target = { el, x, y, over }
}
export function leavePasteTarget(el: HTMLElement): void {
  if (target?.el === el) target = { ...target, over: false }
}
// Where to paste on this chart: the mouse, or null when the paste belongs to another chart / nowhere
export const pasteSpot = (el: HTMLElement): { x: number; y: number; over: boolean } | null =>
  target?.el === el ? target : null

// Width of a pasted text box: its longest line, within limits
export function textWidth(text: string): number {
  const ctx = document.createElement('canvas').getContext('2d')
  if (!ctx) return MIN_TEXT_WIDTH
  ctx.font = TEXT_FONT
  const longest = Math.max(...text.split('\n').map((l) => ctx.measureText(l).width))
  return Math.round(Math.max(MIN_TEXT_WIDTH, Math.min(MAX_TEXT_WIDTH, longest + 12)))
}

// Height of a pasted text box (its lines, plus the padding of the box)
export const textHeight = (text: string): number =>
  Math.round(TEXT_FONT_SIZE * TEXT_LINE * text.split('\n').length + 8)

// The picture shrunk to MAX_IMAGE_SIDE and re-encoded (WebP), with the width it is first shown at
export async function pictureOf(
  file: Blob
): Promise<{ url: string; width: number; aspect: number } | null> {
  const bmp = await createImageBitmap(file).catch(() => null)
  if (!bmp || bmp.width === 0 || bmp.height === 0) return null
  const k = Math.min(1, MAX_IMAGE_SIDE / Math.max(bmp.width, bmp.height))
  const canvas = document.createElement('canvas')
  canvas.width = Math.max(1, Math.round(bmp.width * k))
  canvas.height = Math.max(1, Math.round(bmp.height * k))
  canvas.getContext('2d')?.drawImage(bmp, 0, 0, canvas.width, canvas.height)
  bmp.close()
  // a browser that cannot write WebP (Safari) answers with a PNG, ten times the size
  const webp = canvas.toDataURL('image/webp', IMAGE_QUALITY)
  return {
    url: webp.startsWith('data:image/webp') ? webp : canvas.toDataURL('image/jpeg', IMAGE_QUALITY),
    width: Math.min(canvas.width, IMAGE_WIDTH),
    aspect: canvas.height / canvas.width
  }
}
