import type { IPrimitivePaneView, ISeriesPrimitive, Time } from 'lightweight-charts'

// Draws nothing: calls `onPaint` each time the chart redraws (pan, zoom, new data, price-axis drag...).
// Lets DOM overlays follow the series without a requestAnimationFrame loop running at every screen frame.
export class PaintHookPrimitive implements ISeriesPrimitive<Time> {
  constructor(private readonly onPaint: () => void) {}

  updateAllViews(): void {
    this.onPaint()
  }

  paneViews(): readonly IPrimitivePaneView[] {
    return []
  }
}
