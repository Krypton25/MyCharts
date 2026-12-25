import { useMemo } from 'react'
import { t } from '../i18n'
import { useKept } from '../lib/useKept'
import { COMMODITIES } from '../lib/overviewEdition'
import TreemapView, { quoteTip, useMapOpen, type TreemapGroup } from './TreemapView'

const SYMBOLS = COMMODITIES.flatMap((f) => f.items.map(([s]) => s))

interface Props {
  onOpen: (providerId: string, symbol: string) => void
  onMenu: (e: React.MouseEvent, providerId: string, symbol: string) => void
}

// Commodities heatmap of the Market overview: one block per family, the day's move of each
function CommodityHeatmap({ onOpen, onMenu }: Props): React.JSX.Element {
  const [open] = useMapOpen()
  const state = useKept(
    'heatmap|commodities',
    () => window.api.heatmapQuotes(SYMBOLS),
    2 * 60_000,
    open
  )
  const quotes = state.data?.quotes

  const groups = useMemo(
    (): TreemapGroup[] =>
      !quotes
        ? []
        : COMMODITIES.map((f) => ({
            name: f.name,
            items: f.items.flatMap(([symbol, name, short, weight, providerId]) =>
              !quotes[symbol]
                ? []
                : {
                    key: symbol,
                    label: short,
                    value: weight,
                    pct: quotes[symbol].changePct,
                    tip: quoteTip(name, quotes[symbol]),
                    onOpen: () => onOpen(providerId, symbol),
                    onMenu: (e: React.MouseEvent) => onMenu(e, providerId, symbol)
                  }
            )
          })),
    [quotes, onOpen, onMenu]
  )

  return (
    <TreemapView
      title={t('hmCommoditiesTitle')}
      groups={groups}
      state={state}
      legend={t('hmCommoditiesLegend')}
    />
  )
}

export default CommodityHeatmap
