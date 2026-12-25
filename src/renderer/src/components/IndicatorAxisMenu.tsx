import type { IChartApi } from 'lightweight-charts'
import type { ActiveIndicator } from '../../../shared/indicators'
import type { IndicatorLegendItem } from '../lib/useIndicators'
import { useRef } from 'react'
import { t } from '../i18n'
import { useKeepInView } from '../lib/useKeepInView'
import AxisMenuRow from './AxisMenuRow'

interface IndicatorAxisMenuProps {
  menu: { x: number; y: number; pane: number | null; auto: boolean }
  item: IndicatorLegendItem | undefined // the indicator that owns the pane
  active: ActiveIndicator[]
  chartRef: { current: IChartApi | null }
  patch: (uid: string, patch: { axis?: ActiveIndicator['axis'] }) => void
  close: () => void
}

// Right-click on the price axis of an indicator's own pane: the same kind of options as the chart's axis menu, for this indicator only
function IndicatorAxisMenu({
  menu,
  item,
  active,
  chartRef,
  patch,
  close
}: IndicatorAxisMenuProps): React.JSX.Element | null {
  const ref = useRef<HTMLDivElement>(null)
  useKeepInView(ref)
  if (!item || menu.pane === null) return null
  const axis = active.find((a) => a.uid === item.uid)?.axis ?? {}
  const uid = item.uid
  const pane = menu.pane
  const row = (checked: boolean, label: string, onPick: () => void): React.JSX.Element => (
    <AxisMenuRow
      checked={checked}
      label={label}
      onClick={() => {
        onPick()
        close()
      }}
    />
  )
  return (
    <div
      ref={ref}
      className="axis-menu"
      style={{ right: 0, top: menu.y }}
      onPointerDown={(e) => e.stopPropagation()}
      onContextMenu={(e) => e.preventDefault()}
    >
      <div className="axis-menu-title">{t('axisThisTitle').replace('{name}', item.name)}</div>
      {row(menu.auto, t('autoScaleTip'), () => {
        // Auto -> Manual freezes the range as it is (drag / wheel on the axis then zoom it); Manual -> Auto fits the data again
        chartRef.current?.priceScale('right', pane).setAutoScale(!menu.auto)
      })}
      {row(axis.log === true, t('axisThisLog'), () =>
        patch(uid, { axis: { ...axis, log: !axis.log } })
      )}
      {row(axis.labels !== false, t('axisThisLabels'), () =>
        patch(uid, { axis: { ...axis, labels: axis.labels === false } })
      )}
    </div>
  )
}

export default IndicatorAxisMenu
