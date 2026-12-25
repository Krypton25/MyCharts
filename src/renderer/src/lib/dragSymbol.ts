import type { ChartType } from './chartTheme'

// A symbol dragged from a panel onto a chart: the chart it lands on shows it in place of what it had.
export const DRAG_SYMBOL = 'application/x-mycharts-symbol'

export interface DraggedSymbol {
  providerId: string
  symbol: string
  chartType?: ChartType
}

export function readDraggedSymbol(data: DataTransfer): DraggedSymbol | null {
  try {
    const raw = data.getData(DRAG_SYMBOL)
    if (!raw) return null
    const x = JSON.parse(raw) as Record<string, unknown>
    if (typeof x.providerId !== 'string' || typeof x.symbol !== 'string' || !x.symbol) return null
    return {
      providerId: x.providerId,
      symbol: x.symbol,
      chartType: typeof x.chartType === 'string' ? (x.chartType as ChartType) : undefined
    }
  } catch {
    return null
  }
}
