import { useMemo } from 'react'
import { t } from '../i18n'
import type { OverviewTabId } from '../../../shared/marketOverview'
import { heatmapOf } from '../lib/heatmapLists'
import { STOCK_SOURCE } from '../lib/overviewEdition'
import { usdShort } from '../lib/format'
import { useKept } from '../lib/useKept'
import TreemapView, { quoteTip, useMapOpen, type TreemapGroup } from './TreemapView'

interface Props {
  tab: OverviewTabId
  onOpen: (providerId: string, symbol: string) => void
  onMenu: (e: React.MouseEvent, providerId: string, symbol: string) => void
}

// Heatmap of the largest stocks of a market, by sector: tile size = market value (USD), or the value traded where it is
// not known; colour = move of the day
function StockHeatmap({ tab, onOpen, onMenu }: Props): React.JSX.Element | null {
  const def = useMemo(() => heatmapOf(tab), [tab])
  const [open] = useMapOpen()
  const state = useKept(
    `heatmap|${tab}`,
    () => window.api.heatmapQuotes(def?.sectors.flatMap((s) => s.stocks.map(([sym]) => sym)) ?? []),
    2 * 60_000,
    open && def !== null
  )
  const quotes = state.data?.quotes

  const groups = useMemo(
    (): TreemapGroup[] =>
      !def || !quotes
        ? []
        : def.sectors.map((s) => ({
            name: s.name,
            items: s.stocks.flatMap(([symbol, name]) => {
              const q = quotes[symbol]
              if (!q || q.capUsd === null) return []
              return {
                key: symbol,
                label: symbol.replace(/\.[A-Z]+$/, ''),
                value: q.traded ? Math.sqrt(q.capUsd) : q.capUsd,
                pct: q.changePct,
                tip: `${quoteTip(name, q)}\n${t(q.traded ? 'hmTraded' : 'hmCap')}: ${usdShort(q.capUsd)}`,
                onOpen: () => onOpen(STOCK_SOURCE, symbol),
                onMenu: (e: React.MouseEvent) => onMenu(e, STOCK_SOURCE, symbol)
              }
            })
          })),
    [def, quotes, onOpen, onMenu]
  )

  const traded = Object.values(quotes ?? {}).some((q) => q.traded)
  return (
    def && (
      <TreemapView
        title={def.title}
        groups={groups}
        state={state}
        legend={traded ? t('hmTradedLegend') : undefined}
      />
    )
  )
}

export default StockHeatmap
