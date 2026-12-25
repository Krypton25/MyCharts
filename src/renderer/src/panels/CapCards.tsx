import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { t } from '../i18n'
import { compactAxis, num, usdShort } from '../lib/format'
import { usePref } from '../lib/usePref'
import InfoDot from '../components/InfoDot'
import SeriesCard from '../components/SeriesCard'
import Sparkline from '../components/Sparkline'
import { DRAG_SYMBOL } from '../lib/dragSymbol'
import { useDragReorder } from '../lib/useDragReorder'
import type { Candle } from '../../../shared/types'

// The market capitalisation indices (TOTAL, TOTAL3ES, BTC.D…) as cards: a preview of the curve, a Chart
// button and drag and drop onto a chart — like the on-chain indicators, except that these are real OHLC
// series, so they arrive as candles.
//
// The list below mirrors main/crypto/cryptocap.ts. Any coin works too: type its ticker in the box, and add ".D" to
// any of them for its share of TOTAL.

interface CapDef {
  symbol: string
  about: string // one short line: what this index is
  group: 'totals' | 'dominance' | 'ratios'
}

const CAPS: CapDef[] = [
  { symbol: 'TOTAL', about: 'The whole market.', group: 'totals' },
  { symbol: 'TOTAL2', about: 'Without bitcoin.', group: 'totals' },
  { symbol: 'TOTAL3', about: 'Without bitcoin and ether.', group: 'totals' },
  { symbol: 'OTHERS', about: 'Outside the 10 biggest coins.', group: 'totals' },
  { symbol: 'TOTALES', about: 'Without the stablecoins.', group: 'totals' },
  { symbol: 'TOTAL2ES', about: 'Without bitcoin and the stablecoins.', group: 'totals' },
  { symbol: 'TOTAL3ES', about: 'Without bitcoin, ether and the stablecoins.', group: 'totals' },
  { symbol: 'TOTALE50', about: 'Outside the 50 biggest coins.', group: 'totals' },
  { symbol: 'TOTALE100', about: 'Outside the 100 biggest coins.', group: 'totals' },
  { symbol: 'STABLE.C', about: 'The stablecoins alone.', group: 'totals' },
  { symbol: 'BTC.D', about: 'Bitcoin, % of TOTAL.', group: 'dominance' },
  { symbol: 'ETH.D', about: 'Ether, % of TOTAL.', group: 'dominance' },
  { symbol: 'SOL.D', about: 'Solana, % of TOTAL.', group: 'dominance' },
  { symbol: 'STABLE.C.D', about: 'Stablecoins, % of TOTAL.', group: 'dominance' },
  { symbol: 'OTHERS.D', about: 'Small caps (OTHERS), % of TOTAL.', group: 'dominance' },
  { symbol: 'TOTAL3ES.D', about: 'TOTAL3ES, % of TOTAL.', group: 'dominance' },
  {
    symbol: 'TOTAL3ESBTC',
    about: 'TOTAL3ES divided by the bitcoin capitalization.',
    group: 'ratios'
  },
  { symbol: 'OTHERSBTC', about: 'OTHERS divided by the bitcoin capitalization.', group: 'ratios' },
  { symbol: 'ETHBTC', about: 'Price of ether in bitcoin.', group: 'ratios' }
]
// One line under each group title: what it holds (the duration of the curves is added next to it)
const SUB: Record<CapDef['group'], 'capSubTotals' | 'capSubDominance' | 'capSubRatios'> = {
  totals: 'capSubTotals',
  dominance: 'capSubDominance',
  ratios: 'capSubRatios'
}

const GROUPS: {
  id: CapDef['group']
  label: 'capGroupTotals' | 'capGroupDominance' | 'capGroupRatios'
}[] = [
  { id: 'totals', label: 'capGroupTotals' },
  { id: 'dominance', label: 'capGroupDominance' },
  { id: 'ratios', label: 'capGroupRatios' }
]

type CardState =
  | { status: 'queued' }
  | { status: 'loading' }
  | { status: 'ok'; candles: Candle[] }
  | { status: 'error'; error: string }

// Kept for the session: the tab opened again shows its cards at once
let kept: Record<string, CardState> = {}
let keptAt = 0
const FRESH_MS = 5 * 60_000

interface Props {
  openSymbol: (providerId: string, symbol: string) => void
  openInTab: (providerId: string, symbol: string, chartType?: string) => void
  query: string // typed in the panel's header (OnchainPanel)
  grid: boolean // tiles that put the current value forward, with the last 30 days; off = the whole history
}

const TILE_DAYS = 30

function CapCards({ openSymbol, openInTab, query, grid }: Props): React.JSX.Element {
  const [cards, setCards] = useState(kept)
  const alive = useRef(true)
  useEffect(() => {
    alive.current = true
    return () => {
      alive.current = false
    }
  }, [])
  const put = useCallback((symbol: string, state: CardState): void => {
    // a refresh keeps what is shown until it is answered, and when it fails
    if (state.status !== 'ok' && kept[symbol]?.status === 'ok') return
    kept = { ...kept, [symbol]: state }
    if (alive.current) setCards(kept)
  }, [])
  const load = useCallback(
    async (symbol: string, maxAgeSec?: number): Promise<void> => {
      put(symbol, { status: 'loading' })
      const res = await window.api.getCandles({
        providerId: 'cryptocap',
        symbol,
        timeframe: '1d',
        ...(maxAgeSec === undefined ? {} : { maxAgeSec })
      })
      put(
        symbol,
        res.ok ? { status: 'ok', candles: res.candles } : { status: 'error', error: res.error }
      )
    },
    [put]
  )

  // The order of the cards is remembered per profile (pref capsOrder); a new index goes last
  const [order, setOrder] = usePref<unknown>('capsOrder', null)
  const ordered = useMemo(() => {
    const saved = (Array.isArray(order) ? order : []).flatMap(
      (sym) => CAPS.find((c) => c.symbol === sym) ?? []
    )
    return [...new Set([...saved, ...CAPS])]
  }, [order])
  const drag = useDragReorder(ordered, (c) => c.symbol, setOrder, 'x')
  const dragProps = (sym: string): Record<string, unknown> => ({
    ...drag.rowProps(sym),
    onDragStart: (e: React.DragEvent<HTMLElement>) => {
      drag.handleProps(sym).onDragStart(e)
      // dropped on a chart it takes its place, as candles (real OHLC series); dropped on a card it moves there
      e.dataTransfer.setData(
        DRAG_SYMBOL,
        JSON.stringify({ providerId: 'cryptocap', symbol: sym, chartType: 'candles' })
      )
      e.dataTransfer.effectAllowed = 'copyMove'
    },
    onDragEnd: drag.handleProps(sym).onDragEnd
  })

  const list = useMemo((): CapDef[] => {
    const q = query.trim().toUpperCase()
    if (q === '') return ordered
    const known = CAPS.filter((c) => c.symbol.includes(q) || c.about.toUpperCase().includes(q))
    // What looks like a ticker is taken as a coin too: BTC, LINK, LINK.D…
    return !/^[A-Z0-9]{2,12}(\.D)?$/.test(q) || known.some((c) => c.symbol === q)
      ? known
      : [
          { symbol: q, about: t('capFree'), group: q.endsWith('.D') ? 'dominance' : 'totals' },
          ...known
        ]
  }, [query, ordered])

  // The first card pays for the whole universe (one daily request per coin); the next ones read the cache,
  // so they are loaded one after the other rather than all at once.
  // No "already started" guard here: React runs an effect twice in development (mount, clean-up, mount), and a
  // guard that survives the clean-up left every card on "loading" with no request ever sent.
  // The main process first builds them from the cache, then refreshes the prices in the background and says so
  // (caps:updated): the cards are then read again, without the "loading" state.
  const [round, setRound] = useState(0)
  useEffect(() => window.api.onCapsUpdated(() => setRound((r) => r + 1)), [])
  useEffect(() => {
    if (round === 0 && Date.now() - keptAt < FRESH_MS) return
    let stopped = false
    void (async () => {
      for (const def of CAPS) {
        if (stopped) return
        await load(def.symbol, round > 0 ? 0 : undefined)
      }
      if (CAPS.every((c) => kept[c.symbol]?.status === 'ok')) keptAt = Date.now()
    })()
    return () => {
      stopped = true
    }
  }, [round, load])

  const card = (def: CapDef): React.JSX.Element => {
    const state = cards[def.symbol] ?? { status: 'queued' as const }
    const candles = state.status === 'ok' ? state.candles : []
    const drawn = grid ? candles.slice(-TILE_DAYS - 1) : candles
    const [first, last] = [drawn[0], drawn[drawn.length - 1]]
    const dominance = def.symbol.endsWith('.D')
    const ratio = def.symbol.endsWith('BTC') && def.symbol !== 'BTC'
    const show = (v: number): string =>
      dominance ? `${v.toFixed(2)}%` : ratio ? num(v, 4) : usdShort(v)
    return (
      <SeriesCard
        key={def.symbol}
        name={def.symbol}
        info={def.about}
        value={last ? show(last.close) : ''}
        change={
          first && last && first.close !== 0
            ? {
                pct: (last.close / first.close - 1) * 100,
                over: '30d',
                tip: t('capChange30'),
                digits: 2
              }
            : null
        }
        tiles={grid}
        className={drag.dropClass(def.symbol)}
        {...dragProps(def.symbol)}
        onOpen={() => openSymbol('cryptocap', def.symbol)}
        onTab={() => openInTab('cryptocap', def.symbol, 'candles')}
      >
        {drawn.length > 1 && (
          <Sparkline
            series={[{ points: drawn.map((c) => ({ x: c.time, y: c.close })) }]}
            height={grid ? 42 : 64}
            yFormat={dominance ? show : compactAxis}
            dates
          />
        )}
        {state.status !== 'ok' && (
          <div className="wl-hint small">
            {state.status === 'loading' ? (
              t('loading')
            ) : (
              <button
                className="pill"
                title={state.status === 'error' ? state.error : undefined}
                onClick={() => void load(def.symbol)}
              >
                {t(state.status === 'error' ? 'stRefresh' : 'capLoad')}
              </button>
            )}
          </div>
        )}
      </SeriesCard>
    )
  }

  return (
    <>
      {Object.values(cards).some((c) => c.status === 'loading') &&
        !Object.values(cards).some((c) => c.status === 'ok') && (
          <div className="wl-hint small">{t('capFirstBuild')}</div>
        )}
      <div className="cap-disclaimer">
        <span>{t('capDisclaimer')}</span>
        <InfoDot text={t('capAbout')} align="right" />
      </div>
      {GROUPS.map((g) => {
        const items = list.filter((d) => d.group === g.id)
        if (items.length === 0) return null
        return (
          <div key={g.id} className="cap-group">
            <div className="oc-section">{t(g.label)}</div>
            {/* what the group holds and over how long the preview curves run */}
            <div className="wl-hint small">{`${t(SUB[g.id])} · ${grid ? t('capSubTile').replace('{n}', String(TILE_DAYS)) : t('capSubAll')}`}</div>
            <div className={'oc-cards' + (grid ? ' grid tiles' : '')}>{items.map(card)}</div>
          </div>
        )
      })}
    </>
  )
}

export default CapCards
