import { useMemo } from 'react'
import { t } from '../i18n'
import { usePref } from '../lib/usePref'
import { formatPercent, formatPrice, usdShort } from '../lib/format'
import { byNarrative, useNarratives, type Period } from '../lib/narrativeData'
import { cryptoVenue } from '../lib/cryptoVenue'
import PeriodButtons from './PeriodButtons'
import TreemapView, { type TreemapGroup } from './TreemapView'

const PERIODS: { id: Period; label: string; full: number }[] = [
  { id: 'pct24h', label: '24h', full: 5 },
  { id: 'pct7d', label: '7D', full: 15 },
  { id: 'pct30d', label: '30D', full: 30 }
]

interface Props {
  onOpen: (providerId: string, symbol: string) => void
  onMenu: (e: React.MouseEvent, providerId: string, symbol: string) => void
}

// Crypto heatmap of the Market overview: one block per narrative (Layer 1, DeFi, AI, memes...). The tile size is the
// square root of the market cap or volume (a plain one would leave ether alone on the map), the colour the move over the
// chosen period. Bitcoin is the yardstick of the rotation tile and stays out.
function CryptoHeatmap({ onOpen, onMenu }: Props): React.JSX.Element {
  const state = useNarratives()
  const board = state.data?.data
  const [saved, setPeriod] = usePref<string>('moCryptoPeriod', 'pct24h')
  const period = PERIODS.find((p) => p.id === saved) ?? PERIODS[0]

  const groups = useMemo((): TreemapGroup[] => {
    if (!board) return []
    return byNarrative(board.coins).map((n) => ({
      name: n.name,
      items: n.coins.map((c) => {
        const pct = c[period.id]
        return {
          key: c.id,
          label: c.symbol,
          value: Math.sqrt(c.size),
          pct,
          tip: `${c.name} (${c.symbol}) · ${n.name}\n${formatPrice(c.price)} USD · ${period.label} ${formatPercent(pct)}\n${t('hmCoinSize')}: ${usdShort(c.size)}`,
          onOpen: () => void cryptoVenue(c.symbol).then((v) => onOpen(v.providerId, v.symbol)),
          onMenu: (e: React.MouseEvent) =>
            void cryptoVenue(c.symbol).then((v) => onMenu(e, v.providerId, v.symbol))
        }
      })
    }))
  }, [board, period, onOpen, onMenu])

  return (
    <TreemapView
      title={t('hmCryptoTitle')}
      groups={groups}
      full={period.full}
      legend={t('hmCryptoLegend')}
      state={state}
      controls={<PeriodButtons value={period.id} options={PERIODS} onChange={setPeriod} />}
    />
  )
}

export default CryptoHeatmap
