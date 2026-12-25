export type Box = readonly [left: number, top: number, right: number, bottom: number]

export const W = 360 // width of every figure, in its own units

// n boxes side by side, with room for a title above each
export const columns = (n: number, h: number, top = 20, gap = 10): Box[] =>
  Array.from({ length: n }, (_, i) => {
    const w = (W - 8 - gap * (n - 1)) / n
    return [4 + i * (w + gap), top, 4 + i * (w + gap) + w, h - 4]
  })
