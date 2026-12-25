import { useCallback, useEffect, useRef, useState } from 'react'
import RefreshButton from './RefreshButton'
import type { LiqHeatmap as HeatData } from '../../../shared/onchain'
import LiqHeatmap from './LiqHeatmap'
import { t } from '../i18n'
import { DRAG_SYMBOL, readDraggedSymbol } from '../lib/dragSymbol'
import type { CellConfig } from '../lib/layoutState'
import { useVisibleInterval } from '../lib/visibility'

// Pseudo symbol of the onchain source: the cell shows the liquidation heatmap instead of a price chart
export const LIQ_HEAT_SYMBOL = 'LIQHEAT'
export const isLiqHeat = (providerId: string, symbol: string): boolean =>
  providerId === 'onchain' && symbol === LIQ_HEAT_SYMBOL

interface Props {
  index: number
  multi: boolean
  onFocus: (index: number) => void
  onChange: (index: number, patch: Partial<CellConfig>) => void
  onToggleMaximize: (index: number) => void
}

// A chart cell that holds the liquidation heatmap (dragged there from the on-chain panel). It fills the cell;
// a double-click enlarges it (or restores it) when several charts are on screen; another symbol can be dropped on it.
function LiqHeatmapCell({
  index,
  multi,
  onFocus,
  onChange,
  onToggleMaximize
}: Props): React.JSX.Element {
  const [data, setData] = useState<HeatData | null>(null)
  const [busy, setBusy] = useState(false)
  const boxRef = useRef<HTMLDivElement>(null)
  const aliveRef = useRef(true)

  const load = useCallback((force: boolean): void => {
    setBusy(true)
    void window.api.onchain
      .liqHeat(force)
      .then((d) => aliveRef.current && setData(d))
      .catch(() => undefined)
      .finally(() => aliveRef.current && setBusy(false))
  }, [])

  useEffect(() => {
    aliveRef.current = true
    return () => {
      aliveRef.current = false
    }
  }, [load])
  // every 10 minutes while the window is shown
  const refresh = useCallback(() => load(false), [load])
  useVisibleInterval(refresh, 10 * 60_000)

  return (
    <div
      ref={boxRef}
      className="liq-cell"
      title={multi ? t('liqCellTip') : undefined}
      onPointerDownCapture={() => onFocus(index)}
      onDoubleClick={() => multi && onToggleMaximize(index)}
      onDragOver={(e) => {
        if (!e.dataTransfer.types.includes(DRAG_SYMBOL)) return
        e.preventDefault()
        e.dataTransfer.dropEffect = 'copy'
      }}
      onDrop={(e) => {
        const dropped = readDraggedSymbol(e.dataTransfer)
        if (!dropped) return
        e.preventDefault()
        onChange(index, {
          providerId: dropped.providerId,
          symbol: dropped.symbol,
          ...(dropped.chartType ? { chartType: dropped.chartType } : {})
        })
      }}
    >
      <div className="liq-cell-head">
        <b>{t('heatTitle')}</b>
        <RefreshButton busy={busy} onClick={() => load(true)} />
      </div>
      {data ? <LiqHeatmap data={data} fill /> : <div className="wl-hint small">{t('loading')}</div>}
    </div>
  )
}

export default LiqHeatmapCell
