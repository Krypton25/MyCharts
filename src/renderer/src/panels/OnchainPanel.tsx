import { useCallback, useMemo, useRef, useState } from 'react'
import RefreshButton from '../components/RefreshButton'
import InfoDot from '../components/InfoDot'
import CapCards from './CapCards'
import CapCheck from './CapCheck'
import CyclesTab from './CyclesTab'
import VolOutcomes from '../components/VolOutcomes'
import MetricCard, { CycleLegend } from './MetricCard'
import FearGreedGauge, { ALT_SEASON_ZONES } from '../components/FearGreedGauge'
import AltChecklist from '../components/AltChecklist'
import EtfFlowsChart from '../components/EtfFlowsChart'
import LiqDailyChart from '../components/LiqDailyChart'
import LiqHeatmap from '../components/LiqHeatmap'
import { LIQ_HEAT_SYMBOL } from '../components/LiqHeatmapCell'
import OrderBookChart from '../components/OrderBookChart'
import DetailChart, { type DetailRange } from '../components/DetailChart'
import SourceHealthLine from '../components/SourceHealthLine'
import TopCoinTiles from '../components/TopCoinTiles'
import { t } from '../i18n'
import { usePref } from '../lib/usePref'
import {
  compactValue,
  formatDay,
  formatNewsTime,
  formatPercent as pct,
  num,
  usdShort
} from '../lib/format'
import { loadAltSeason } from '../lib/altSeason'
import { answered, useKept } from '../lib/useKept'
import Segmented from '../components/Segmented'
import { busyCount, requestSeries, useSeries } from '../lib/onchainSeries'
import { onchainMetric } from '../../../shared/onchain'
import { DRAG_SYMBOL } from '../lib/dragSymbol'
import { DETAILS, PREVIEWS, TILE_SERIES, type BtcTab } from './btcLayout'
import type { PanelProps } from './registry'
import { EDITION } from '../../../shared/edition'

type Tab = 'market' | 'caps' | BtcTab
// Some figures have no source in every edition (shared/edition.ts)
const has = (id: string): boolean => onchainMetric(id) !== undefined
const { marketCaps, fundFlows } = EDITION
// Cards under the Market tab: sentiment and where the money goes (bitcoin, altcoins, dollars)
const MARKET_INDICATORS = ['fear-greed', 'btc-dominance', 'stable-dominance', 'eth-btc'].filter(has)
const BTC_TABS: { id: BtcTab; label: Parameters<typeof t>[0] }[] = [
  { id: 'valuation', label: 'ocValuation' },
  { id: 'cycles', label: 'cyTab' },
  { id: 'onchain', label: 'ocOnchain' },
  { id: 'network', label: 'ocNetwork' },
  { id: 'derivatives', label: 'ocDerivatives' },
  { id: 'flows', label: 'ocFlows' }
]
const isTab = (v: unknown): v is Tab =>
  typeof v === 'string' &&
  (v === 'market' || (v === 'caps' && marketCaps) || BTC_TABS.some((b) => b.id === v))
const INTRO: Partial<Record<Tab, Parameters<typeof t>[0]>> = {
  market: 'ocIntroMarket',
  valuation: 'ocIntroValuation',
  cycles: 'cyIntro',
  onchain: 'ocIntroOnchain',
  network: 'ocIntroNetwork',
  derivatives: 'ocIntroDerivatives',
  flows: 'ocIntroFlows'
}

const fmt = (v: number | undefined, digits = 2, suffix = ''): string =>
  v === undefined ? '—' : `${num(v, digits)}${suffix}`
const usd = (v: number | undefined, digits = 0): string =>
  v === undefined ? '—' : `$${num(v, digits)}`
const btcOf = (v: number | undefined): string => (v === undefined ? '—' : `${compactValue(v)} BTC`)
const days = (v: number | undefined): string =>
  v === undefined ? '—' : `${Math.round(v)} ${t('ocDays')}`
const MIN = 60_000

function Tile({
  label,
  value,
  tone,
  info
}: {
  label: string
  value: string
  tone?: number | null
  info?: string
}): React.JSX.Element {
  const cls = tone === null || tone === undefined ? '' : tone >= 0 ? ' up' : ' down'
  return (
    <div className="oc-tile">
      <span className="oc-label">
        {label}
        {info && <InfoDot text={info} align="right" />}
      </span>
      <b className={cls.trim()}>{value}</b>
    </div>
  )
}

// Tiles (value first) or list (wide curves)
const LAYOUTS = [
  { value: 'tiles', label: t('ocTiles'), title: t('ocTilesTip') },
  { value: 'list', label: t('ocList'), title: t('ocListTip') }
] as const
const RANGES = (
  [
    ['30d', '30D'],
    ['1y', '1Y'],
    ['cycles', t('ocCycles')],
    ['all', t('ocAllTime')]
  ] as [DetailRange, string][]
).map(([value, label]) => ({ value, label, title: t('ocRangeTip') }))

// What the market cap computation is doing in the background (the cards show the cached build meanwhile)
function CapStatusLine(): React.JSX.Element | null {
  const st = useKept('caps-status', () => answered(window.api.caps.status()), 2000).data?.value
  const text = st?.building
    ? t('capBuilding')
    : st?.filling
      ? t('capFilling')
          .replace('{done}', String(st.filling.done))
          .replace('{total}', String(st.filling.total))
      : st?.refreshing
        ? t('ocUpdating')
        : null
  return text ? <div className="oc-updating">{text}</div> : null
}

// Where the bitcoin-data.com queue stands
function QuotaLine(): React.JSX.Element | null {
  const bd = useKept('bd-status', () => answered(window.api.onchain.bdStatus()), 30_000).data?.value
  if (!bd || bd.waiting === 0) return null
  return (
    <div className="oc-updating" title={t('ocQuotaTip')}>
      {t('ocQuotaLine')
        .replace('{used}', String(bd.used))
        .replace('{cap}', String(bd.cap))
        .replace('{n}', String(bd.waiting))}
    </div>
  )
}

// The ₿ panel. Crypto: Market (gauges, market tiles, top coins) and Caps (market cap series). Bitcoin: Valuation,
// On-chain, Network, Derivatives and Flows, each with tiles, detailed charts and preview cards. The series come from
// the main process (shared/btcMetrics.ts lists them); the network and market snapshots are read live.
function OnchainPanel(props: PanelProps): React.JSX.Element {
  // the cards are drawn again only when their series changes: the two functions they get stay the same
  const openers = useRef(props)
  openers.current = props
  const openSymbol = useCallback(
    (pid: string, sym: string): void => openers.current.openSymbol(pid, sym),
    []
  )
  const openInTab = useCallback(
    (pid: string, sym: string, type?: string): void => openers.current.openInTab(pid, sym, type),
    []
  )
  const [tabRaw, setTab] = usePref<string>('onchainTab', 'market')
  const tab: Tab = isTab(tabRaw) ? tabRaw : 'valuation' // the tabs of before v3.27 open Valuation
  const btc = tab !== 'market' && tab !== 'caps'
  const [range, setRange] = usePref<DetailRange>('onchainRange', 'all')
  const [layout, setLayout] = usePref<'tiles' | 'list'>('onchainLayout', 'tiles')
  const [capGrid, setCapGrid] = usePref<boolean>('capsGrid', true) // the Caps tab opens as tiles
  const [capQuery, setCapQuery] = useState('')
  const [capCheckOpen, setCapCheckOpen] = useState(false)

  // Each source is read while a tab that shows it is open
  const on = (...tabs: Tab[]): boolean => tabs.includes(tab)
  const api = window.api.onchain
  const snapS = useKept('oc-snapshot', (f) => answered(api.snapshot(f)), 5 * MIN, btc)
  const marketS = useKept('oc-market', (f) => answered(api.market(f)), 5 * MIN, on('market'))
  const altS = useKept('altSeason', loadAltSeason, 30 * MIN, marketCaps && on('market', 'cycles'))
  const etfS = useKept(
    'oc-etf',
    (f) => answered(api.etf(f)),
    30 * MIN,
    fundFlows && on('flows', 'cycles')
  )
  const liqS = useKept('oc-liq', (f) => answered(api.liqDaily(f)), 30 * MIN, on('derivatives'))
  const heatS = useKept('oc-heat', (f) => answered(api.liqHeat(f)), 15 * MIN, on('derivatives'))
  const bookS = useKept('oc-book', (f) => answered(api.book(f)), 20_000, on('derivatives'))
  const treasS = useKept(
    'oc-treasuries',
    (f) => answered(api.treasuries(f)),
    60 * MIN,
    fundFlows && on('flows')
  )
  const sources = [snapS, marketS, altS, etfS, liqS, heatS, bookS, treasS]
  const snap = snapS.data?.value
  const market = marketS.data?.value
  const alt = altS.data?.value
  const etf = etfS.data?.value
  const liq = liqS.data?.value
  const heat = heatS.data?.value
  const book = bookS.data?.value
  const treasuries = treasS.data?.value
  const main = tab === 'market' ? marketS : snapS // what the time in the header is about

  // The series of the tab: tiles and preview cards (the detailed charts ask for their own)
  const ids = useMemo(() => {
    if (!btc) return tab === 'market' ? MARKET_INDICATORS : []
    const list = [...TILE_SERIES[tab], ...PREVIEWS[tab]]
    const overlays = list
      .map((id) => onchainMetric(id)?.overlay)
      .filter((x): x is string => x !== undefined)
    return [...new Set([...list, ...overlays])]
  }, [tab, btc])
  const all = useSeries(ids)
  const last = (id: string): number | undefined => all[id]?.data?.points.at(-1)?.v
  // Coins leaving the exchanges (a negative netflow) read as good news
  const outflowTone = (id: string): number | null => {
    const v = last(id)
    return v === undefined ? null : -v
  }
  const updating = busyCount(all)
  // Day of the last value of a daily series (UTC days), as the info of its tile
  const dayInfo = (id: string): string | undefined => {
    const p = all[id]?.data?.points.at(-1)
    return p && t('ocDailyInfo').replace('{day}', new Date(p.t * 1000).toISOString().slice(0, 10))
  }
  // Valuation tiles: the live price read with the snapshot (the time in the header); the last daily close, a day or
  // two old, only when that source did not answer
  const price = snap ? (snap.priceUsd ?? last('btc-price')) : undefined
  const athReturn = ((): number | undefined => {
    const close = last('btc-price')
    const r = last('btc-ath-return')
    if (price === undefined || close === undefined || r === undefined || r <= -100) return undefined
    return (price / Math.max(price, close / (1 + r / 100)) - 1) * 100
  })()

  const tiles = layout === 'tiles'
  const card = (id: string, children?: React.ReactNode): React.JSX.Element | null => {
    const def = onchainMetric(id)
    if (!def) return null
    return (
      <MetricCard
        key={id}
        def={def}
        state={all[id]}
        overlay={def.overlay ? all[def.overlay] : undefined}
        range={range}
        tiles={tiles}
        openSymbol={openSymbol}
        openInTab={openInTab}
      >
        {children}
      </MetricCard>
    )
  }
  const previews = (list: string[], extra?: Record<string, React.ReactNode>): React.JSX.Element => (
    <>
      <div className="oc-section">{t('ocPreviews')}</div>
      <div className={'oc-cards' + (tiles ? ' grid tiles' : '')}>
        {list.map((id) => card(id, extra?.[id]))}
      </div>
    </>
  )
  const details = (which: BtcTab): React.JSX.Element[] =>
    DETAILS[which].map((d) => (
      <DetailChart
        key={d.id}
        chartId={d.id}
        title={t(d.title)}
        info={[d.info].flat().map((k) => t(k))}
        lines={d.lines}
        range={range}
        log={d.log}
        leftLog={d.leftLog}
        piMarkers={d.piMarkers}
        paneZones={d.paneZones}
        zones={d.zones}
        openInTab={openInTab}
      />
    ))

  const funding7 = ((): number | undefined => {
    const pts = all['funding-rate']?.data?.points.slice(-7) ?? []
    return pts.length > 0 ? pts.reduce((s, p) => s + p.v, 0) / pts.length : undefined
  })()
  const liqDay = liq?.days.at(-1)
  const etfDay = etf?.days.at(-1)
  const missingData =
    tab === 'market'
      ? (market?.errors.length ?? 0) > 0
      : btc
        ? (snap?.errors.length ?? 0) > 0 || ids.some((id) => all[id]?.status === 'error')
        : false

  return (
    <div className="onchain">
      <div className="oc-head">
        <div className="lm-tabs">
          <span className="lm-tab-group" title={t('ocGroupCryptoTip')}>
            <button className={tab === 'market' ? 'on' : ''} onClick={() => setTab('market')}>
              {t('ocMarket')}
            </button>
            {marketCaps && (
              <button className={tab === 'caps' ? 'on' : ''} onClick={() => setTab('caps')}>
                {t('ocCaps')}
              </button>
            )}
          </span>
          <span className="lm-tab-group" title={t('ocGroupBtcTip')}>
            {BTC_TABS.map((b) => (
              <button key={b.id} className={tab === b.id ? 'on' : ''} onClick={() => setTab(b.id)}>
                {t(b.label)}
              </button>
            ))}
          </span>
        </div>
        {/* Only where something is missing: a source that fails in the background is not worth a permanent banner */}
        {missingData && <SourceHealthLine />}

        {tab !== 'caps' && (
          <div className="wl-toolbar">
            <RefreshButton
              busy={updating > 0 || sources.some((s) => s.busy)}
              onClick={() => {
                sources.forEach((s) => s.reload())
                requestSeries(ids, true)
              }}
            />
            <Segmented value={range} options={RANGES} onChange={setRange} />
            <Segmented value={layout} options={LAYOUTS} onChange={setLayout} />
            <InfoDot
              text={[t('ocSourcesTip'), t('ocCyclesTip'), t('ocOpenTip'), t('ocLayoutTip')]}
              align="right"
            />
            <span className="wl-status" title={t('ocClockTip')}>
              {main.data
                ? formatNewsTime(main.data.value.asOf)
                : (main.error ?? (main.busy ? t('loading') : ''))}
            </span>
          </div>
        )}
        {tab === 'caps' && (
          <div className="wl-toolbar">
            <input
              className="wl-input"
              style={{ flex: 1, minWidth: 80 }}
              placeholder={t('capSearch')}
              value={capQuery}
              onChange={(e) => setCapQuery(e.target.value)}
            />
            <Segmented
              value={capGrid ? 'tiles' : 'list'}
              options={LAYOUTS}
              onChange={(v) => setCapGrid(v === 'tiles')}
            />
            <button
              className={'pill' + (capCheckOpen ? ' on' : '')}
              title={t('capCheckTip')}
              onClick={() => setCapCheckOpen(!capCheckOpen)}
            >
              {t('capCheck')}
            </button>
          </div>
        )}
        {tab === 'caps' && <CapStatusLine />}
        {INTRO[tab] && <div className="oc-intro">{t(INTRO[tab])}</div>}
        {range === 'cycles' && tab !== 'caps' && <CycleLegend />}
        {updating > 0 && (
          <div className="oc-updating">{t('ocUpdatingN').replace('{n}', String(updating))}</div>
        )}
        {on('onchain', 'valuation', 'cycles') && <QuotaLine />}
      </div>

      {tab === 'market' && market && (
        <>
          <div className="fg-pair">
            <FearGreedGauge
              value={market.fearGreed}
              label={market.fearGreedLabel}
              history={market.fearGreedHistory}
            />
            {marketCaps && (
              <FearGreedGauge
                title={t('altSeason')}
                zones={ALT_SEASON_ZONES}
                ends={[t('altEndBtc'), t('altEndAlt')]}
                value={alt?.index}
                label={
                  alt?.index === undefined
                    ? undefined
                    : alt.index >= 75
                      ? t('altSeasonAlt')
                      : alt.index <= 25
                        ? t('altSeasonBtc')
                        : t('altSeasonNone')
                }
                history={alt?.history}
                info={
                  <InfoDot
                    align="right"
                    text={[
                      t('altSeasonTip'),
                      alt?.beat !== undefined
                        ? t('altSeasonBeat')
                            .replace('{n}', String(alt.beat))
                            .replace('{of}', String(alt.count ?? 50))
                        : (altS.error ?? ''),
                      alt?.best && alt.best.length > 0
                        ? t('altSeasonBest') +
                          ' ' +
                          alt.best.map((b) => `${b.symbol} ${pct(b.vsBtc, 0)}`).join(', ')
                        : ''
                    ].filter((x) => x !== '')}
                  />
                }
              />
            )}
          </div>
          {marketCaps && (
            <>
              <AltChecklist btcDominance={market.btcDominance} fearGreed={market.fearGreed} />
              <div className="oc-grid">
                <Tile
                  label={t('ocMarketCap')}
                  value={usdShort(market.marketCap)}
                  tone={market.marketCapChangePct ?? null}
                />
                <Tile
                  label={t('ocMarketCapChange')}
                  value={pct(market.marketCapChangePct)}
                  tone={market.marketCapChangePct ?? null}
                />
                {market.volume24h !== undefined && (
                  <Tile label={t('ocVolume24')} value={usdShort(market.volume24h)} />
                )}
                <Tile
                  label={t('ocBtcDom')}
                  value={fmt(market.btcDominance, 1, '%')}
                  info={t('ocDomInfo')}
                />
                <Tile
                  label={t('ocEthDom')}
                  value={fmt(market.ethDominance, 1, '%')}
                  info={t('ocDomInfo')}
                />
                <Tile label={t('ocStableDom')} value={fmt(market.stableDominance, 1, '%')} />
                <Tile label={t('ocCoins')} value={fmt(market.activeCoins, 0)} />
              </div>
            </>
          )}
          {market.top && market.top.length > 0 && (
            <TopCoinTiles top={market.top} openSymbol={openSymbol} openInTab={openInTab} />
          )}
          {market.errors.length > 0 && (
            <div className="wl-hint small">
              {t('ocPartial').replace('{list}', market.errors.join(', '))}
            </div>
          )}
        </>
      )}

      {tab === 'market' && (
        <>
          <div className="oc-section">{t('ocIndicators')}</div>
          <div className={'oc-cards' + (tiles ? ' grid tiles' : '')}>
            {MARKET_INDICATORS.map((id) => card(id))}
          </div>
        </>
      )}

      {tab === 'valuation' && (
        <>
          <div className="oc-grid">
            <Tile
              label={t('ocPrice')}
              value={usd(price)}
              info={snap && snap.priceUsd === undefined ? dayInfo('btc-price') : t('ocPriceInfo')}
            />
            <Tile
              label={t('ocAthReturn')}
              value={fmt(athReturn, 1, '%')}
              tone={athReturn ?? null}
            />
            <Tile
              label={t('ocRealizedPrice')}
              value={usd(last('realized-price'))}
              info={dayInfo('realized-price')}
              tone={
                price !== undefined && last('realized-price') !== undefined
                  ? price - (last('realized-price') as number)
                  : null
              }
            />
            <Tile
              label={t('ocProdCost')}
              value={usd(snap?.productionCost)}
              info={t('ocProdCostTip')}
              tone={
                snap?.productionCost && snap.priceUsd ? snap.priceUsd - snap.productionCost : null
              }
            />
          </div>
          {details('valuation')}
          {previews(PREVIEWS.valuation)}
        </>
      )}

      {tab === 'cycles' && (
        <>
          <CyclesTab
            detail={(id) => details('cycles').find((d) => d.key === id)}
            alt={alt ?? null}
            etf={etf ?? null}
            openInTab={openInTab}
          />
          {previews(PREVIEWS.cycles)}
        </>
      )}

      {tab === 'onchain' && (
        <>
          <div className="oc-grid">
            <Tile label={t('ocLthSupply')} value={btcOf(last('lth-supply'))} />
            <Tile label={t('ocSthSupply')} value={btcOf(last('sth-supply'))} />
            <Tile label={t('ocSupplyProfit')} value={fmt(last('supply-profit'), 1, '%')} />
            {has('exchange-reserve') && (
              <>
                <Tile label={t('ocExchReserve')} value={btcOf(last('exchange-reserve'))} />
                <Tile
                  label={t('ocExchNetflow')}
                  value={fmt(last('exchange-netflow'), 0, ' BTC')}
                  tone={
                    last('exchange-netflow') === undefined
                      ? null
                      : -(last('exchange-netflow') as number)
                  }
                  info={t('ocExchNetflowTip')}
                />
              </>
            )}
          </div>
          {details('onchain')}
          {previews(PREVIEWS.onchain)}
        </>
      )}

      {tab === 'network' && (
        <>
          {details('network')}
          {previews(PREVIEWS.network)}
          {snap && (
            <>
              <div className="oc-section">{t('ocSecMining')}</div>
              <div className="oc-grid">
                <Tile label={t('ocHashrate')} value={fmt(snap.hashrate, 0, ' EH/s')} />
                <Tile
                  label={t('ocDifficulty')}
                  value={
                    snap.difficulty === undefined ? '—' : `${(snap.difficulty / 1e12).toFixed(1)} T`
                  }
                />
                <Tile
                  label={t('ocRetarget')}
                  value={`${snap.difficultyChangePct === undefined ? '—' : pct(snap.difficultyChangePct)} · ${days(snap.retargetInDays)}`}
                  tone={snap.difficultyChangePct ?? null}
                />
                <Tile label={t('ocBlockTime')} value={fmt(snap.avgBlockMinutes, 1, ' min')} />
                <Tile
                  label={t('ocHashprice')}
                  value={`${usd(snap.hashpriceUsd, 2)}/PH/day`}
                  info={t('ocHashpriceTip')}
                />
                <Tile label={t('ocMinerRevenue')} value={usdShort(snap.minerRevenueUsd)} />
                <Tile
                  label={t('ocSubsidy')}
                  value={`${fmt(snap.subsidy, 3)} + ${fmt(snap.feePerBlock, 3)} BTC`}
                />
                <Tile label={t('ocFeeShare')} value={fmt(snap.feeSharePct, 1, '%')} />
                <Tile
                  label={t('ocProdCost')}
                  value={usd(snap.productionCost)}
                  info={t('ocProdCostTip')}
                  tone={
                    snap.productionCost && snap.priceUsd
                      ? snap.priceUsd - snap.productionCost
                      : null
                  }
                />
                <Tile
                  label={t('ocPriceCost')}
                  value={
                    snap.productionCost && snap.priceUsd
                      ? (snap.priceUsd / snap.productionCost).toFixed(2)
                      : '—'
                  }
                />
              </div>
              {snap.topPools && snap.topPools.length > 0 && (
                <div className="oc-pools">
                  <span className="oc-label">{t('ocPools')}</span>
                  {snap.topPools.map((p) => (
                    <span key={p.name} className="oc-pool">
                      <i style={{ width: `${Math.min(100, p.share * 2)}%` }} />
                      {p.name} <b>{p.share.toFixed(1)}%</b>
                    </span>
                  ))}
                </div>
              )}
              <div className="oc-section">{t('ocSecNetwork')}</div>
              <div className="oc-grid">
                <Tile label={t('ocPrice')} value={usd(snap.priceUsd)} />
                <Tile label={t('ocHeight')} value={fmt(snap.blockHeight, 0)} />
                <Tile
                  label={t('ocHalving')}
                  value={`${days(snap.halvingInDays)} · ${snap.halvingDate ? formatDay(snap.halvingDate) : '—'}`}
                />
                <Tile
                  label={t('ocSupply')}
                  value={
                    snap.supplyMined === undefined
                      ? '—'
                      : `${fmt(snap.supplyMined / 1e6, 3, 'M')} · ${((snap.supplyMined / 21e6) * 100).toFixed(2)}%`
                  }
                />
                <Tile label={t('ocBlockSize')} value={fmt(snap.avgBlockSize, 2, ' MB')} />
                {snap.lightningCapacity !== undefined && (
                  <Tile
                    label={t('ocLightning')}
                    value={`${fmt(snap.lightningCapacity, 0, ' BTC')} · ${compactValue(snap.lightningChannels)}`}
                  />
                )}
                <Tile label={t('ocTxDay')} value={compactValue(last('tx-count'))} />
                <Tile label={t('ocActiveAddr')} value={compactValue(last('active-addresses'))} />
              </div>
              <div className="oc-section">{t('ocSecMempool')}</div>
              <div className="oc-grid">
                <Tile
                  label={t('ocMempool')}
                  value={`${fmt(snap.mempoolCount, 0)} · ${fmt(snap.mempoolVsize, 1, ' vMB')}`}
                />
                <Tile
                  label={t('ocFees')}
                  value={`${fmt(snap.feeFastest, 0)} / ${fmt(snap.feeHour, 0)} / ${fmt(snap.feeEconomy, 0)}`}
                  info={t('ocFeesTip')}
                />
              </div>
              {snap.errors.length > 0 && (
                <div className="wl-hint small">
                  {t('ocPartial').replace('{list}', snap.errors.join(', '))}
                </div>
              )}
            </>
          )}
        </>
      )}

      {tab === 'derivatives' && (
        <>
          <div className="oc-grid">
            <Tile label={t('ocOpenInterest')} value={usdShort(last('oi-usd'))} />
            <Tile
              label={t('ocFunding')}
              value={`${fmt(last('funding-rate'), 4, '%')} · 7d ${fmt(funding7, 4, '%')}`}
              tone={last('funding-rate') ?? null}
              info={t('ocFundingTip')}
            />
            <Tile
              label={t('ocLiq24')}
              value={usdShort(liqDay && liqDay.long + liqDay.short)}
              info={
                liqDay
                  ? `${t('liqLongs')} ${usdShort(liqDay.long)} · ${t('liqShorts')} ${usdShort(liqDay.short)} (${liqDay.date})`
                  : undefined
              }
            />
            <Tile label={t('ocLongShort')} value={fmt(last('long-short'), 2)} />
            <Tile
              label={t('ocBasis')}
              value={`${fmt(last('basis-quarterly'), 2, '%')} · ${fmt(last('basis-perp'), 3, '%')}`}
              info={t('ocBasisTip')}
            />
          </div>
          <div
            className="oc-heat-drag"
            draggable
            title={t('heatDragTip')}
            onDragStart={(e) => {
              e.dataTransfer.setData(
                DRAG_SYMBOL,
                JSON.stringify({ providerId: 'onchain', symbol: LIQ_HEAT_SYMBOL })
              )
              e.dataTransfer.effectAllowed = 'copy'
            }}
            onDoubleClick={() => openInTab('onchain', LIQ_HEAT_SYMBOL)}
          >
            <div className="oc-section">{t('heatTitle')}</div>
            {heat ? (
              <LiqHeatmap data={heat} />
            ) : (
              <div className="wl-hint small">{t('loading')}</div>
            )}
          </div>
          {details('derivatives')}
          <VolOutcomes />
          <div className="oc-section">{t('liqTitle')}</div>
          {liq ? <LiqDailyChart data={liq} /> : <div className="wl-hint small">{t('loading')}</div>}
          <div className="oc-section">{t('bookTitle')}</div>
          {book ? (
            <OrderBookChart data={book} />
          ) : (
            <div className="wl-hint small">{t('loading')}</div>
          )}
          {previews(PREVIEWS.derivatives)}
        </>
      )}

      {tab === 'flows' && (
        <>
          <div className="oc-grid">
            {fundFlows && (
              <>
                <Tile
                  label={t('ocEtfDaily')}
                  value={usdShort(etfDay?.flow)}
                  tone={etfDay?.flow ?? null}
                  info={etfDay?.date}
                />
                <Tile
                  label={t('etfCumulative')}
                  value={usdShort(etf?.cumulative)}
                  tone={etf?.cumulative ?? null}
                />
                <Tile label={t('etfNetAssets')} value={usdShort(etf?.netAssets)} />
              </>
            )}
            <Tile label={t('ocStableCap')} value={usdShort(last('stablecoin-cap'))} />
            <Tile
              label={t('ocStableIssuance')}
              value={usdShort(last('stablecoin-issuance'))}
              tone={last('stablecoin-issuance') ?? null}
            />
            <Tile
              label={t('ocExchNetflow')}
              value={fmt(last('exchange-netflow'), 0, ' BTC')}
              tone={outflowTone('exchange-netflow')}
              info={t('ocExchNetflowTip')}
            />
            <Tile
              label={t('ocEthNetflow')}
              value={fmt(last('eth-exchange-netflow'), 0, ' ETH')}
              tone={outflowTone('eth-exchange-netflow')}
              info={t('ocExchNetflowTip')}
            />
          </div>
          {fundFlows && (
            <>
              <div className="oc-section">{t('etfTitle')}</div>
              {etf ? (
                <EtfFlowsChart data={etf} />
              ) : (
                <div className="wl-hint small">{t('loading')}</div>
              )}
            </>
          )}
          {details('flows')}
          {previews(PREVIEWS.flows, {
            'treasury-holdings':
              treasuries && treasuries.companies.length > 0 ? (
                <div className="oc-treasury">
                  {treasuries.companies.map((c) => (
                    <span key={c.name}>
                      {c.name} <b>{compactValue(c.btc)}</b>
                    </span>
                  ))}
                </div>
              ) : undefined
          })}
        </>
      )}

      {tab === 'caps' && capCheckOpen && <CapCheck />}
      {tab === 'caps' && (
        <CapCards openSymbol={openSymbol} openInTab={openInTab} query={capQuery} grid={capGrid} />
      )}
    </div>
  )
}

export default OnchainPanel
