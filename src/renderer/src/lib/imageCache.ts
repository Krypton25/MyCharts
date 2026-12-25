// Decoded pictures of the image drawings, shared by every chart. A picture decodes asynchronously: the charts
// subscribe and repaint once it is ready.
const cache = new Map<string, HTMLImageElement>()
const MAX_KEPT = 60 // decoded, a picture takes megabytes: the oldest one is decoded again if it comes back
const listeners = new Set<() => void>()

export function imageOf(src: string): HTMLImageElement | null {
  const known = cache.get(src)
  if (known) return known.complete && known.naturalWidth > 0 ? known : null
  const img = new Image()
  img.onload = () => listeners.forEach((l) => l())
  img.src = src
  cache.set(src, img)
  if (cache.size > MAX_KEPT) cache.delete(cache.keys().next().value as string)
  return null
}

export function onImageLoad(listener: () => void): () => void {
  listeners.add(listener)
  return () => listeners.delete(listener)
}
