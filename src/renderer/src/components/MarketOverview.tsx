import { useCallback, useState } from 'react'
import { t } from '../i18n'
import type { Candle } from '../../../shared/types'
import {
  OVERVIEW_TABS,
  type OverviewTabId,
  type OverviewTile
} from '../../../shared/marketOverview'
import { formatNewsTime, formatPercent, formatPrice } from '../lib/format'
import { useOnline } from '../lib/online'
import { cryptoTiles, tileKey, useTiles, type TileData } from '../lib/overviewData'
import { useKept } from '../lib/useKept'
import Sparkline from './Sparkline'
import CentralBankTile from './CentralBankTile'
import MarketNews from './MarketNews'
import StockHeatmap from './StockHeatmap'
import ValuationsTile from './ValuationsTile'
import CryptoHeatmap from './CryptoHeatmap'
import RotationTile from './RotationTile'
import LeverageTile from './LeverageTile'
import CommodityHeatmap from './CommodityHeatmap'
import RatiosTile from './RatiosTile'
import CurrencyStrength from './CurrencyStrength'
import DxyTile from './DxyTile'
import { BANKS_OF_TAB } from '../../../shared/rateWatch'
import SymbolMenu, { type SymbolMenuTarget } from './SymbolMenu'
import { usePref } from '../lib/usePref'
import { EDITION } from '../../../shared/edition'

const MIN_WIDTH = 260
// Two tile columns: 2 x 150 + gap 6 + padding 20 + scrollbar 17 + border 1 = 344, with a little room
const DEFAULT_WIDTH = 360
const MAX_WIDTH = 900
const clampWidth = (w: number): number =>
  Math.round(Math.max(MIN_WIDTH, Math.min(MAX_WIDTH, Number.isFinite(w) ? w : DEFAULT_WIDTH)))

type OverviewView = 'markets' | 'news'
const VIEWS: OverviewView[] = EDITION.news ? ['markets', 'news'] : ['markets']

// Change written with the decimals of the price (2, or 4 under 1: currencies, small coins)
const fmtChange = (v: number, price: number): string =>
  v.toLocaleString('en-US', {
    minimumFractionDigits: Math.abs(price) < 10 ? 4 : 2,
    maximumFractionDigits: Math.abs(price) < 10 ? 4 : 2
  })

interface TileProps {
  tile: OverviewTile
  data: TileData | null | undefined
  onOpen: () => void
  onMenu: (e: React.MouseEvent) => void
  extra?: React.ReactNode // a last line (the Bitcoin panel adds the capitalisation)
  fallback?: { last: number; changePct: number | null } // what to show when the source has no chart for it
}

export function Tile({
  tile,
  data,
  onOpen,
  onMenu,
  extra,
  fallback
}: TileProps): React.JSX.Element {
  const up = (data?.change ?? fallback?.changePct ?? 0) >= 0
  // each line takes the colour of its own move (the 30 days may go up while the day goes down)
  const spark = (c: Candle[], base?: number): React.JSX.Element =>
    c.length > 1 ? (
      <Sparkline
        series={[
          {
            points: c.map((b) => ({ x: b.time, y: b.close })),
            color: c[c.length - 1].close >= (base ?? c[0].close) ? 'var(--up)' : 'var(--down)'
          }
        ]}
        width={140}
        height={30}
      />
    ) : (
      <div className="mo-empty" />
    )
  return (
    <button
      type="button"
      className="mo-tile"
      title={`${tile.symbol} · ${tile.about}`}
      onClick={onOpen}
      onContextMenu={onMenu}
    >
      <div className="mo-head">
        <span className="mo-name">{tile.name}</span>
        <span className="mo-price">
          {data
            ? formatPrice(data.last)
            : fallback
              ? formatPrice(fallback.last)
              : data === null
                ? '—'
                : '…'}
        </span>
      </div>
      <div className={'mo-chg ' + (up ? 'up' : 'down')}>
        {data && data.change !== null
          ? `${data.change >= 0 ? '+' : ''}${fmtChange(data.change, data.last)} (${formatPercent(data.changePct ?? 0)})`
          : !data && fallback?.changePct != null
            ? formatPercent(fallback.changePct)
            : ' '}
      </div>
      <div className="mo-charts">
        {!data?.quarter && (
          <div className="mo-chart">
            <span>1D</span>
            {spark(
              data?.day ?? [],
              data && data.change !== null ? data.last - data.change : undefined
            )}
          </div>
        )}
        <div className="mo-chart">
          <span>30D</span>
          {spark(data?.month ?? [])}
        </div>
        {data?.quarter && (
          <div className="mo-chart">
            <span>3M</span>
            {spark(data.quarter)}
          </div>
        )}
      </div>
      {extra}
    </button>
  )
}

interface MarketOverviewProps {
  tab: OverviewTabId
  onTab: (tab: OverviewTabId) => void
  onClose: () => void
  openSymbol: (providerId: string, symbol: string) => void
  openInTab: (providerId: string, symbol: string) => void
}

// Collapsible left pane: indices, crypto, commodities and currencies at a glance, two tiles per row
function MarketOverview({
  tab: savedTab,
  onTab,
  onClose,
  openSymbol,
  openInTab
}: MarketOverviewProps): React.JSX.Element {
  // a tab saved by an older version (the former "US Rates" tab) opens the first one
  const tab = OVERVIEW_TABS.some((x) => x.id === savedTab) ? savedTab : OVERVIEW_TABS[0].id
  const [menu, setMenu] = useState<SymbolMenuTarget | null>(null)
  const [savedWidth, setSavedWidth] = usePref<number>('moWidth', DEFAULT_WIDTH)
  const [dragWidth, setDragWidth] = useState<number | null>(null)
  const width = clampWidth(dragWidth ?? savedWidth)
  const [savedView, setView] = usePref<OverviewView>('moView', 'markets')
  const view: OverviewView = VIEWS.includes(savedView) ? savedView : 'markets'

  // Drag the right edge to widen the pane (saved when the mouse is released)
  const onResizeDown = (e: React.PointerEvent<HTMLDivElement>): void => {
    e.preventDefault()
    const handle = e.currentTarget
    const startX = e.clientX
    const startWidth = width
    let last = startWidth
    handle.setPointerCapture(e.pointerId)
    const onMove = (ev: PointerEvent): void => {
      last = clampWidth(startWidth + ev.clientX - startX)
      setDragWidth(last)
    }
    const onUp = (): void => {
      handle.removeEventListener('pointermove', onMove)
      handle.removeEventListener('pointerup', onUp)
      handle.removeEventListener('pointercancel', onUp)
      setSavedWidth(last)
      setDragWidth(null)
    }
    handle.addEventListener('pointermove', onMove)
    handle.addEventListener('pointerup', onUp)
    handle.addEventListener('pointercancel', onUp)
  }
  const closeMenu = useCallback(() => setMenu(null), [])
  const openMenu = useCallback(
    (e: React.MouseEvent, providerId: string, symbol: string) =>
      setMenu({ x: e.clientX, y: e.clientY, providerId, symbol }),
    []
  )
  const online = useOnline()
  const crypto = useKept(
    'cryptoTiles',
    cryptoTiles,
    3600_000,
    view === 'markets' && tab === 'crypto'
  ).data?.value
  // the News view loads no tile
  const tiles =
    view === 'news'
      ? []
      : tab === 'crypto' && crypto
        ? crypto
        : (OVERVIEW_TABS.find((x) => x.id === tab)?.tiles ?? [])
  const data = useTiles(tiles)
  // the oldest of the tiles shown: a tile that no longer refreshes shows here
  const times = tiles.flatMap((x) => data.get(tileKey(x))?.at ?? [])
  const stamp = times.length > 0 ? Math.min(...times) : null

  return (
    <aside className="mo-pane" aria-label={t('moTitle')} style={{ width }}>
      <div
        className="mo-resize"
        title={t('moResize')}
        onPointerDown={onResizeDown}
        onDoubleClick={() => setSavedWidth(DEFAULT_WIDTH)}
      />
      <div className="mo-top">
        <span className="mo-title">{t('moTitle')}</span>
        {stamp !== null && (
          <span className="mo-stamp" title={t('moUpdated')}>
            {formatNewsTime(stamp)}
          </span>
        )}
        <button
          type="button"
          className="mo-close"
          title={t('moClose')}
          aria-label={t('moClose')}
          onClick={onClose}
        >
          ×
        </button>
      </div>
      {VIEWS.length > 1 && (
        <div className="mo-views" role="tablist">
          {VIEWS.map((v) => (
            <button
              key={v}
              type="button"
              role="tab"
              aria-selected={view === v}
              className={'mo-view' + (view === v ? ' active' : '')}
              onClick={() => setView(v)}
            >
              {t(v === 'news' ? 'moViewNews' : 'moViewMarkets')}
            </button>
          ))}
        </div>
      )}
      {view === 'news' ? (
        <MarketNews />
      ) : (
        <>
          <div className="mo-tabs" role="tablist">
            {OVERVIEW_TABS.map((x) => (
              <button
                key={x.id}
                type="button"
                role="tab"
                aria-selected={tab === x.id}
                className={'mo-tab' + (tab === x.id ? ' active' : '')}
                onClick={() => onTab(x.id)}
              >
                {x.label}
              </button>
            ))}
          </div>
          {!online && <div className="offline-note">⚠ {t('offlineNote')}</div>}
          <div className="mo-grid">
            {/* heatmap, valuations (US), central banks, then the index / ETF tiles */}
            {tab === 'crypto' ? (
              <CryptoHeatmap onOpen={openSymbol} onMenu={openMenu} />
            ) : tab === 'commodities' ? (
              <CommodityHeatmap onOpen={openSymbol} onMenu={openMenu} />
            ) : tab === 'currencies' ? (
              <CurrencyStrength onOpen={openSymbol} onMenu={openMenu} />
            ) : (
              <StockHeatmap tab={tab} onOpen={openSymbol} onMenu={openMenu} />
            )}
            {tab === 'us' && EDITION.valuations && <ValuationsTile />}
            {tab === 'crypto' && (
              <>
                <RotationTile />
                <LeverageTile />
                <div className="mo-split" />
              </>
            )}
            {tab === 'commodities' && (
              <>
                <RatiosTile onOpen={openSymbol} />
                <div className="mo-split" />
              </>
            )}
            {tab === 'currencies' && (
              <>
                <DxyTile onOpen={openSymbol} />
                <div className="mo-split" />
              </>
            )}
            {(BANKS_OF_TAB[tab] ?? []).map((bank) => (
              <CentralBankTile key={bank} bank={bank} />
            ))}
            {(BANKS_OF_TAB[tab]?.length ?? 0) > 0 && <div className="mo-split" />}
            {tiles.map((tile) => (
              <Tile
                key={tileKey(tile)}
                tile={tile}
                data={data.get(tileKey(tile))}
                onOpen={() => openSymbol(tile.providerId ?? 'equities', tile.symbol)}
                onMenu={(e) => {
                  e.preventDefault()
                  openMenu(e, tile.providerId ?? 'equities', tile.symbol)
                }}
              />
            ))}
          </div>
        </>
      )}
      {menu && <SymbolMenu target={menu} onClose={closeMenu} openInTab={openInTab} />}
    </aside>
  )
}

export default MarketOverview
