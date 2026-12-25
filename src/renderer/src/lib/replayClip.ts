import type { IndicatorForced, IndicatorRunResponse } from '../../../shared/indicators'

type Ok = Extract<IndicatorRunResponse, { ok: true }>

// Bar replay: the indicators are computed on the whole history (so each bar has its real value), but only what belongs
// to the bars already played is drawn. `count` = number of bars shown, `lastTime` = time of the last of them.
export function clipResult(r: Ok, count: number, lastTime: number): Ok {
  const upTo = <T extends { time: number }>(pts: T[]): T[] => {
    let n = pts.length
    while (n > 0 && pts[n - 1].time > lastTime) n--
    return n === pts.length ? pts : pts.slice(0, n)
  }
  const last = count - 1 // index of the last bar shown (x of labels / lines / boxes are bar positions)
  const drawings = <D extends Partial<IndicatorForced>>(d: D): D => ({
    ...d,
    ...(d.labels ? { labels: d.labels.filter((l) => l.x <= last) } : {}),
    ...(d.lines ? { lines: d.lines.filter((l) => Math.min(l.x1, l.x2) <= last) } : {}),
    ...(d.boxes ? { boxes: d.boxes.filter((b) => b.left === null || b.left <= last) } : {}),
    ...(d.polylines
      ? { polylines: d.polylines.filter((p) => p.points.every((q) => q.x <= last)) }
      : {}),
    ...(d.linefills
      ? {
          linefills: d.linefills.filter(
            (f) => Math.min(f.line1.x1, f.line1.x2, f.line2.x1, f.line2.x2) <= last
          )
        }
      : {})
  })
  return {
    ...drawings(r),
    plots: r.plots.map((p) => ({ ...p, points: upTo(p.points) })),
    fills: r.fills.map((f) => ({ ...f, points: upTo(f.points) })),
    backgrounds: r.backgrounds.map((b) => ({ ...b, points: upTo(b.points) })),
    shapes: r.shapes.map((s) => ({ ...s, points: upTo(s.points) })),
    polygons: r.polygons?.filter((p) => p.points.every((q) => q.x <= last)),
    ...(r.candles ? { candles: r.candles.map((c) => ({ ...c, points: upTo(c.points) })) } : {}),
    ...(r.barColors
      ? { barColors: r.barColors.map((c) => ({ ...c, points: upTo(c.points) })) }
      : {}),
    ...(r.forced ? { forced: drawings(r.forced) } : {})
  }
}
