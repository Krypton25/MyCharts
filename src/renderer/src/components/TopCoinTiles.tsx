import { useCallback, useEffect, useMemo, useState } from 'react'
import { t } from '../i18n'
import type { MarketSnapshot } from '../../../shared/onchain'
import type { OverviewTile } from '../../../shared/marketOverview'
import { abbreviateBig } from '../lib/format'
import { isOnline } from '../lib/online'
import { tileKey, useTiles } from '../lib/overviewData'
import { Tile } from './MarketOverview'
import SymbolMenu, { type SymbolMenuTarget } from './SymbolMenu'

type Coin = NonNullable<MarketSnapshot['top']>[number]

interface Props {
  top: Coin[]
  openSymbol: (providerId: string, symbol: string) => void
  openInTab: (providerId: string, symbol: string) => void
}

// The ten biggest coins as preview tiles (day and 30-day lines of the Binance pair), with the price, the change
// and the capitalisation of the summary table. A coin Binance does not list (LEO…) uses its OKX pair instead;
// if OKX has none either, the tile keeps the price of the table.
const onOkx = new Set<string>() // coins whose Binance pair failed, for the rest of the session

const coinTile = (c: Coin, okx: boolean): OverviewTile & { providerId: string } => ({
  providerId: okx ? 'okx' : 'binance',
  symbol: okx ? `${c.symbol}-USDT` : `${c.symbol}USDT`,
  name: c.symbol,
  about: c.name
})
function TopCoinTiles({ top, openSymbol, openInTab }: Props): React.JSX.Element {
  const [okx, setOkx] = useState<ReadonlySet<string>>(() => new Set(onOkx))
  const tiles = useMemo(() => top.map((c) => coinTile(c, okx.has(c.symbol))), [top, okx])
  const data = useTiles(tiles)
  const [menu, setMenu] = useState<SymbolMenuTarget | null>(null)
  const closeMenu = useCallback(() => setMenu(null), [])
  // null: Binance answers for others and not for this one
  useEffect(() => {
    const onBinance = tiles.filter((x) => x.providerId === 'binance')
    const missing = onBinance.filter((x) => data.get(tileKey(x)) === null)
    if (missing.length === 0 || !isOnline()) return
    if (!onBinance.some((x) => data.get(tileKey(x))?.at)) return
    missing.forEach((x) => onOkx.add(x.name))
    setOkx(new Set(onOkx))
  })
  return (
    <>
      <div className="oc-section">{t('ocTop10')}</div>
      <div className="mo-grid oc-top-grid">
        {top.map((c, i) => {
          const tile = tiles[i]
          return (
            <Tile
              key={c.symbol}
              tile={tile}
              data={data.get(tileKey(tile))}
              fallback={{ last: c.price, changePct: c.changePct }}
              onOpen={() => openSymbol(tile.providerId, tile.symbol)}
              onMenu={(e) => {
                e.preventDefault()
                setMenu({
                  x: e.clientX,
                  y: e.clientY,
                  providerId: tile.providerId,
                  symbol: tile.symbol
                })
              }}
              extra={
                <div className="mo-extra">
                  <span>
                    #{i + 1} {c.name}
                  </span>
                  {c.marketCap !== null && (
                    <span>{`${t('ocCapShort')} ${abbreviateBig(c.marketCap)}`}</span>
                  )}
                </div>
              }
            />
          )
        })}
      </div>
      {menu && <SymbolMenu target={menu} onClose={closeMenu} openInTab={openInTab} />}
    </>
  )
}

export default TopCoinTiles
