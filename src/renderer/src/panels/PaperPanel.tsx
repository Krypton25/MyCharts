import { SkippedWarning } from '../components/SizeWarning'
import { skippedSince } from '../../../shared/paper'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { usePref } from '../lib/usePref'
import { askConfirm } from '../components/ConfirmHost'
import InfoDot from '../components/InfoDot'
import { symbolLabel } from '../lib/symbolLabel'
import { livePrice } from '../lib/livePrice'
import { changePaper, changePortfolio, placeMarketOrder } from '../lib/paperOrder'
import { useVisibleInterval } from '../lib/visibility'
import { t } from '../i18n'
import { DEFAULT_STRATEGY_SETTINGS, sanitizeStrategies } from '../../../shared/strategy'
import {
  MAX_ORDERS,
  MAX_PORTFOLIOS,
  checkPendingOrder,
  PAPER_MARKS_HIDDEN_PREF,
  PAPER_MARKS_REMOVED_PREF,
  tradesToCsv,
  equityCurve,
  newPortfolio,
  priceKey,
  sanitizePaper,
  summarize,
  type PaperLiveRun,
  type PaperOrderType,
  type PaperPortfolio,
  type PaperState,
  type PaperPosition,
  MAX_TRADES,
  PAPER_FULL,
  isScriptTrade,
  liveTrades
} from '../../../shared/paper'
import type { PanelProps } from './registry'
import {
  groupsOf,
  ruleScriptIds,
  ruleTimeframes,
  ruleTradeTimeframe,
  scaleInFirstShare,
  type RuleSet
} from '../../../shared/ruleStrategy'
import { timeframeLabel } from '../lib/timeframes'
import type { Timeframe } from '../../../shared/types'
import { GearIcon, TrashIcon } from '../components/Icons'
import Segmented from '../components/Segmented'
import EquityCurve, { type Curve } from '../components/EquityCurve'
import NumberInput from '../components/NumberInput'
import OrderTermsFields, {
  DEFAULT_TERMS,
  termsOf,
  type OrderTerms
} from '../components/OrderTermsFields'
import Tile from '../components/Tile'
import {
  enNumber,
  formatNewsTime,
  formatPercent,
  formatPrice,
  money,
  parseNumber
} from '../lib/format'
import { errorText } from '../../../shared/values'
import { EMPTY_PLAN, type PlanDraft } from '../lib/planDraft'
import PlanCheck from './PlanCheck'
import { newId } from '../../../shared/newId'

const cash = (v: number): string => money(v, 2)
const qtyText = (v: number): string => enNumber(0, 6).format(v)
const when = formatNewsTime
const SHOWN_TRADES = 100
// The timeframes a strategy reads: the chart's for a Pine one; for a rule one, those its conditions pick, and the
// chart's when one of them picks none ("1d / 1w")
const timeframesOf = (rules: RuleSet | undefined, chart: Timeframe): string => {
  if (!rules) return timeframeLabel(chart)
  const usesChart = groupsOf(rules.side).some((g) =>
    rules.groups[g].conditions.some((c) => !c.timeframe)
  )
  const tfs = [...new Set([...(usesChart ? [chart] : []), ...ruleTimeframes(rules)])]
  return tfs.map(timeframeLabel).join(' / ')
}
const tone = (v: number): string => (v > 0 ? 'up' : v < 0 ? 'down' : '')

// Paper trading. Several fictional portfolios (tabs); orders typed by hand, or played by a saved strategy that is
// "followed live": the portfolio remembers when you started it and the Refresh button replays the strategy on the
// latest bars and adds the signals that came after that moment. Prices of the open positions come from the quotes.
function PaperPanel({
  providerId,
  symbol,
  timeframe,
  headerSlot,
  indicators
}: PanelProps): React.JSX.Element {
  const [raw] = usePref<PaperState>('paper', sanitizePaper(null))
  const [, setMarksHidden] = usePref<boolean>(PAPER_MARKS_HIDDEN_PREF, false)
  const [marksRemoved, setMarksRemoved] = usePref<boolean>(PAPER_MARKS_REMOVED_PREF, false) // "Show on chart" off (all portfolios)
  const state = useMemo(() => sanitizePaper(raw), [raw])
  const pf = state.portfolios.find((p) => p.id === state.active) ?? state.portfolios[0]
  const [prices, setPrices] = useState<Record<string, number>>({})
  const [savedStrategies] = usePref<unknown>('strategies', null)
  const strategies = useMemo(() => sanitizeStrategies(savedStrategies), [savedStrategies])
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [showSettings, setShowSettings] = useState(false)
  const [view, setView] = useState<'trade' | 'plan'>('trade')
  const [plan, setPlan] = useState<PlanDraft>(EMPTY_PLAN)
  // order form
  const [terms, setTerms] = useState(DEFAULT_TERMS)
  const [sizeText, setSizeText] = useState('') // value of the order, in money
  const [orderType, setOrderType] = useState<'market' | PaperOrderType>('market')
  const [priceText, setPriceText] = useState('') // price of a limit or stop order (a market order has none)
  // live form
  const [stratId, setStratId] = useState('')
  const [liveSize, setLiveSize] = useState(1000)
  const [liveTerms, setLiveTerms] = useState<OrderTerms>({ ...DEFAULT_TERMS, kind: 'perp' })
  const aliveRef = useRef(true)
  const stateRef = useRef(state)
  stateRef.current = state

  useEffect(() => {
    aliveRef.current = true
    return () => {
      aliveRef.current = false
    }
  }, [])
  const save = (change: (cur: PaperState) => PaperState): void =>
    void changePaper(change).then(setError)
  const patchPf = (id: string, fn: (p: PaperPortfolio) => PaperPortfolio): void =>
    void changePortfolio(id, fn).then(setError)

  // Real-time prices (1 minute bars from the source, no cache) of what the portfolio holds, of the pending orders
  // and of the symbol of the chart, for the figures of the panel. Every 15 s while the window is shown: the pending
  // orders themselves are filled by the main process (main/strategy/paperEngine.ts), shown or not.
  const refreshPrices = useCallback(async (): Promise<void> => {
    const cur = stateRef.current
    const p = cur.portfolios.find((x) => x.id === cur.active)
    if (!p) return
    const wanted = new Map<string, { providerId: string; symbol: string }>()
    wanted.set(priceKey(providerId, symbol), { providerId, symbol })
    for (const q of summarize(p, {}).positions)
      wanted.set(priceKey(q.providerId, q.symbol), { providerId: q.providerId, symbol: q.symbol })
    for (const o of p.orders)
      wanted.set(priceKey(o.providerId, o.symbol), { providerId: o.providerId, symbol: o.symbol })
    const fresh: Record<string, number> = {}
    await Promise.all(
      [...wanted.entries()].map(async ([k, w]) => {
        const r = await livePrice(w.providerId, w.symbol)
        if (r) fresh[k] = r.last
      })
    )
    if (aliveRef.current) setPrices((prev) => ({ ...prev, ...fresh }))
  }, [providerId, symbol])
  useVisibleInterval(refreshPrices, 15_000, [pf.id, pf.trades.length])

  const sum = useMemo(() => summarize(pf, prices), [pf, prices])
  const last = prices[priceKey(providerId, symbol)]
  const curves = useMemo((): Curve[] => {
    const points = equityCurve(pf, sum.equity, Date.now()).map((p) => ({
      t: p.t / 1000,
      v: p.value
    }))
    const flat = [points[0], points[points.length - 1]].map(({ t: at }) => ({
      t: at,
      v: pf.capital
    }))
    return [
      { label: t('paperEquity'), color: 'var(--strat-line)', points },
      { label: t('paperInitialCapital'), color: 'var(--strat-hold)', points: flat }
    ]
  }, [pf, sum.equity])

  // A market order never uses a price typed by hand or an old quote: the source is asked at the moment of the order
  const liveQuote = async (pid: string, sym: string): Promise<number | null> => {
    const r = await livePrice(pid, sym)
    if (!r) return null
    setPrices((prev) => ({ ...prev, [priceKey(pid, sym)]: r.last }))
    return r.last
  }

  const place = async (side: 'buy' | 'sell'): Promise<void> => {
    const size = parseNumber(sizeText) ?? 0
    if (!(size > 0)) return setError(t('paperNeedSize'))
    setBusy(true)
    setError(null)
    try {
      if (orderType === 'market') {
        const problem = await placeMarketOrder(pf, {
          providerId,
          symbol,
          side,
          value: size,
          ...termsOf(terms)
        })
        setError(problem)
        if (!problem) setSizeText('')
        return
      }
      const px = await liveQuote(providerId, symbol)
      if (px === null) return setError(t('paperNoPrice'))
      // limit / stop: waits for the price (main/strategy/paperEngine.ts)
      const trigger = parseNumber(priceText) ?? 0
      const problem = checkPendingOrder(orderType, side, trigger, px)
      if (problem) return setError(problem)
      if (pf.orders.length >= MAX_ORDERS) return setError(t('paperTooManyOrders'))
      patchPf(pf.id, (p) => ({
        ...p,
        orders: [
          ...p.orders,
          {
            id: newId(),
            createdAt: Date.now(),
            providerId,
            symbol,
            side,
            type: orderType,
            trigger,
            sizeUsd: size,
            ...termsOf(terms)
          }
        ]
      }))
      setSizeText('')
      setPriceText('')
    } finally {
      if (aliveRef.current) setBusy(false)
    }
  }

  const closePosition = async (q: PaperPosition): Promise<void> => {
    setBusy(true)
    const problem = await placeMarketOrder(pf, {
      providerId: q.providerId,
      symbol: q.symbol,
      kind: q.kind,
      side: 'sell',
      closes: true,
      ...(q.kind === 'perp' ? { leverage: q.lev } : {})
    }).catch(errorText)
    if (!aliveRef.current) return
    setError(problem)
    setBusy(false)
  }

  const exportCsv = (): void => {
    const blob = new Blob([tradesToCsv(pf)], { type: 'text/csv;charset=utf-8' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `paper-${pf.name.replace(/[^\p{L}\p{N} _-]/gu, '').trim() || 'portfolio'}.csv`
    document.body.appendChild(a)
    a.click()
    a.remove()
    window.setTimeout(() => URL.revokeObjectURL(url), 1000)
  }

  // ---- live scripts ----
  const startLive = (): void => {
    const s = strategies.find((x) => x.id === stratId)
    if (!s || !(liveSize > 0)) return setError(t('paperLiveNeed'))
    const run: PaperLiveRun = {
      id: newId(),
      strategyId: s.id,
      name: s.name,
      providerId,
      symbol,
      timeframe,
      sizeUsd: liveSize,
      ...{ leverage: 1, ...termsOf(liveTerms) },
      startedAt: Date.now(),
      lastRefresh: null
    }
    setError(null)
    patchPf(pf.id, (p) => ({ ...p, live: [...p.live, run] }))
  }

  // Replays one run on the latest bars; adds the signals that are newer than its start and not yet recorded
  // A rule strategy runs on the lowest timeframe of its conditions (run.timeframe: the chart's when it started, for
  // the conditions that pick none) and sends the code of the scripts they name
  const scriptsOf = (r: RuleSet): Record<string, string> =>
    Object.fromEntries(
      ruleScriptIds(r).flatMap((id) => {
        const def = indicators?.scripts.find((x) => x.id === id)
        return def ? [[id, def.code]] : []
      })
    )
  const refreshRun = async (run: PaperLiveRun): Promise<void> => {
    const strat = strategies.find((s) => s.id === run.strategyId)
    if (!strat)
      return patchPf(pf.id, (p) => ({
        ...p,
        live: p.live.map((l) => (l.id === run.id ? { ...l, error: t('paperLiveMissing') } : l))
      }))
    // the run has its own size (sizeUsd); this one only decides which entries are filled, kept as it was so that a
    // run already followed does not get older trades
    const settings = { ...DEFAULT_STRATEGY_SETTINGS, initialCapital: pf.capital }
    const base = run.timeframe as Timeframe
    const res = await window.api.runStrategy(
      strat.rules
        ? {
            providerId: run.providerId,
            symbol: run.symbol,
            timeframe: ruleTradeTimeframe(strat.rules, base),
            code: '',
            rules: strat.rules,
            scripts: scriptsOf(strat.rules),
            settings
          }
        : {
            providerId: run.providerId,
            symbol: run.symbol,
            timeframe: base,
            code: strat.code,
            settings
          }
    )
    if (!aliveRef.current) return
    if (!res.ok)
      return patchPf(pf.id, (p) => ({
        ...p,
        live: p.live.map((l) => (l.id === run.id ? { ...l, error: res.error } : l))
      }))
    patchPf(pf.id, (p) => {
      const added = liveTrades(
        p,
        run,
        res.report.trades,
        strat.rules && scaleInFirstShare(strat.rules)
      )
      const full = p.trades.length + added.length > MAX_TRADES
      return {
        ...p,
        trades: full ? p.trades : [...p.trades, ...added],
        live: p.live.map((l) =>
          l.id === run.id
            ? {
                ...l,
                lastRefresh: Date.now(),
                error: full ? PAPER_FULL : undefined,
                skippedAt: skippedSince(l, res.report)
              }
            : l
        )
      }
    })
  }
  const refreshAll = async (): Promise<void> => {
    setBusy(true)
    try {
      for (const run of pf.live)
        await refreshRun(
          stateRef.current.portfolios
            .find((x) => x.id === pf.id)
            ?.live.find((l) => l.id === run.id) ?? run
        )
      await refreshPrices()
    } catch (e) {
      if (aliveRef.current) setError(errorText(e))
    }
    if (aliveRef.current) setBusy(false)
  }

  // ---- portfolios ----
  const addPortfolio = (): void => {
    if (state.portfolios.length >= MAX_PORTFOLIOS) return
    const p = newPortfolio(
      t('paperDefaultName').replace('{n}', String(state.portfolios.length + 1))
    )
    save((cur) => ({ portfolios: [...cur.portfolios, p], active: p.id }))
  }
  const removePortfolio = (): void => {
    void askConfirm(t('paperDeleteConfirm').replace('{name}', pf.name)).then((ok) => {
      if (!ok) return
      save((cur) =>
        sanitizePaper({ ...cur, portfolios: cur.portfolios.filter((p) => p.id !== pf.id) })
      )
    })
  }
  const numField = (
    label: string,
    value: number,
    onSet: (v: number) => void,
    [min, max, step]: [number, number, number],
    suffix = ''
  ): React.JSX.Element => (
    <label className="al-field">
      <span className="st-label">{label}</span>
      <NumberInput
        key={pf.id}
        value={value}
        min={min}
        max={max}
        step={step}
        onChange={onSet}
        width={90}
      />
      {suffix}
    </label>
  )

  const tile = (label: string, value: string, tone?: number): React.JSX.Element => (
    <Tile label={label} value={value} tone={tone} />
  )
  const gain = sum.equity - pf.capital

  // "Show on chart": one switch for every portfolio, at the right of the title of the pane (the legend trash turns it off)
  const showOnChart = (
    <label className="al-check paper-show-chart" title={t('paperShowOnChartTip')}>
      <input
        type="checkbox"
        checked={!marksRemoved}
        onChange={(e) => {
          setMarksRemoved(!e.target.checked)
          if (e.target.checked) setMarksHidden(false)
        }}
      />{' '}
      {t('paperShowOnChart')}
    </label>
  )

  const views = (
    <div className="pc-tabs">
      <Segmented
        value={view}
        options={[
          { value: 'trade', label: t('pcTabTrade') },
          { value: 'plan', label: t('pcTab') }
        ]}
        onChange={setView}
      />
    </div>
  )
  if (view === 'plan')
    return (
      <div className="paper-panel">
        {views}
        <PlanCheck
          providerId={providerId}
          symbol={symbol}
          timeframe={timeframe}
          draft={plan}
          onDraft={setPlan}
        />
      </div>
    )

  return (
    <div className="paper-panel">
      {views}
      {headerSlot ? (
        createPortal(showOnChart, headerSlot)
      ) : (
        <div className="paper-show-row">{showOnChart}</div>
      )}
      <div className="wl-tabbar paper-tabs">
        <div className="wl-tabs">
          {state.portfolios.map((p) => (
            <div
              key={p.id}
              className={'wl-tab' + (p.id === pf.id ? ' active' : '')}
              onClick={() => save((cur) => ({ ...cur, active: p.id }))}
            >
              <span className="wl-tab-name">{p.name}</span>
            </div>
          ))}
          <button
            className="icon-btn"
            title={t('paperNew')}
            onClick={addPortfolio}
            disabled={state.portfolios.length >= MAX_PORTFOLIOS}
          >
            +
          </button>
        </div>
        <span className="paper-tabs-right">
          <button
            className="icon-btn"
            title={t('paperDelete')}
            disabled={state.portfolios.length <= 1}
            onClick={removePortfolio}
          >
            <TrashIcon />
          </button>
          <button
            className="icon-btn"
            title={t('paperSettings')}
            onClick={() => setShowSettings(!showSettings)}
          >
            <GearIcon />
          </button>
          <InfoDot text={[t('paperAbout1'), t('paperAbout2')]} align="right" />
        </span>
      </div>

      {showSettings && (
        <div className="paper-settings">
          <label className="al-field">
            <span className="st-label">{t('paperName')}</span>
            <input
              className="wl-input"
              defaultValue={pf.name}
              key={pf.id + 'n'}
              maxLength={40}
              onBlur={(e) =>
                e.target.value.trim() &&
                patchPf(pf.id, (p) => ({ ...p, name: e.target.value.trim() }))
              }
            />
          </label>
          {numField(
            t('paperCapital'),
            pf.capital,
            (capital) => patchPf(pf.id, (p) => ({ ...p, capital })),
            [1, 1e12, 100]
          )}
          {numField(
            t('paperFeeSpot'),
            pf.feeSpotPct,
            (feeSpotPct) => patchPf(pf.id, (p) => ({ ...p, feeSpotPct })),
            [0, 5, 0.01],
            '%'
          )}
          {numField(
            t('paperFeePerp'),
            pf.feePerpPct,
            (feePerpPct) => patchPf(pf.id, (p) => ({ ...p, feePerpPct })),
            [0, 5, 0.01],
            '%'
          )}
          <div className="wl-hint small">{t('paperSettingsNote')}</div>
          <div className="notes-actions">
            <button
              className="pill"
              onClick={() =>
                void askConfirm(t('paperResetConfirm').replace('{name}', pf.name), {
                  yes: t('paperReset')
                }).then((ok) => {
                  if (!ok) return
                  patchPf(pf.id, (p) => ({
                    ...p,
                    trades: [],
                    orders: [],
                    live: p.live.map((l) => ({
                      ...l,
                      startedAt: Date.now(),
                      lastRefresh: null,
                      skippedAt: undefined
                    }))
                  }))
                })
              }
            >
              {t('paperReset')}
            </button>
            <button
              className="pill"
              disabled={state.portfolios.length <= 1}
              onClick={removePortfolio}
            >
              {t('paperDelete')}
            </button>
          </div>
        </div>
      )}

      <div className="oc-grid">
        {tile(t('paperEquity'), cash(sum.equity))}
        {tile(
          t('paperPnl'),
          `${gain >= 0 ? '+' : ''}${cash(gain)} (${formatPercent((gain / pf.capital) * 100)})`,
          gain
        )}
        {tile(t('paperRealized'), cash(sum.realized), sum.realized)}
        {tile(t('paperUnrealized'), cash(sum.unrealized), sum.unrealized)}
        {tile(t('paperFees'), cash(sum.fees))}
        {sum.funding !== 0 && tile(t('paperFunding'), cash(sum.funding), -sum.funding)}
        {tile(t('paperFree'), cash(sum.free))}
      </div>

      <div className="oc-section">
        {t('paperOrder').replace('{s}', symbolLabel(providerId, symbol))}
      </div>
      <div className="paper-order">
        <OrderTermsFields value={terms} onChange={setTerms} />
        <input
          className="wl-input"
          style={{ width: 90 }}
          inputMode="decimal"
          value={sizeText}
          placeholder={t('paperSizePh')}
          onChange={(e) => setSizeText(e.target.value)}
        />
        <select
          className="tf-select"
          value={orderType}
          onChange={(e) => setOrderType(e.target.value as 'market' | PaperOrderType)}
          title={t('paperOrderTypeTip')}
        >
          <option value="market">{t('paperMarket')}</option>
          <option value="limit">{t('paperLimit')}</option>
          <option value="stop">{t('paperStop')}</option>
        </select>
        {orderType !== 'market' && (
          <input
            className="wl-input"
            style={{ width: 90 }}
            inputMode="decimal"
            value={priceText}
            placeholder={last ? String(last) : t('paperPricePh')}
            onChange={(e) => setPriceText(e.target.value)}
          />
        )}
        <button className="pill up-btn" disabled={busy} onClick={() => void place('buy')}>
          {t('paperBuy')}
        </button>
        <button className="pill down-btn" disabled={busy} onClick={() => void place('sell')}>
          {t(terms.kind === 'perp' ? 'paperShort' : 'paperSell')}
        </button>
      </div>
      <div className="wl-hint small">
        {orderType === 'market' ? t('paperMarketNote') : t('paperPendingNote')}
      </div>
      {error && <div className="srv-warn">{error}</div>}

      <div className="oc-section">{t('paperPositions')}</div>
      {sum.positions.length === 0 ? (
        <div className="wl-hint small">{t('paperNoPositions')}</div>
      ) : (
        <div className="h-scroll">
          <table className="oc-check-table">
            <thead>
              <tr>
                <th>{t('paperSymbol')}</th>
                <th>{t('paperQty')}</th>
                <th>{t('paperAvg')}</th>
                <th>{t('paperLast')}</th>
                <th>P&amp;L</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {sum.positions.map((q) => {
                const px = prices[priceKey(q.providerId, q.symbol)]
                const pnl = px ? q.qty * (px - q.avg) : 0
                return (
                  <tr key={q.key}>
                    <td title={q.kind}>
                      {q.symbol}{' '}
                      <span className="wl-hint small">
                        {q.kind === 'perp'
                          ? `${q.qty < 0 ? 'short' : 'long'} ${Number(q.lev.toFixed(2))}×`
                          : 'spot'}
                      </span>
                    </td>
                    <td>{qtyText(q.qty)}</td>
                    <td>{formatPrice(q.avg)}</td>
                    <td>{px ? formatPrice(px) : '—'}</td>
                    <td className={tone(pnl)}>{px ? cash(pnl) : '—'}</td>
                    <td>
                      <button
                        className="link-btn"
                        disabled={busy}
                        onClick={() => void closePosition(q)}
                      >
                        {t('paperClose')}
                      </button>
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      )}

      {pf.orders.length > 0 && (
        <>
          <div className="oc-section">{t('paperPendingTitle')}</div>
          <div className="h-scroll">
            <table className="oc-check-table">
              <tbody>
                {pf.orders.map((o) => (
                  <tr key={o.id} title={when(o.createdAt)}>
                    <td className={o.side === 'buy' ? 'up' : 'down'}>
                      {o.type} {o.side}
                      {o.kind === 'perp' && o.leverage && o.leverage > 1 ? ` ${o.leverage}×` : ''}
                    </td>
                    <td>{o.symbol}</td>
                    <td>@ {formatPrice(o.trigger)}</td>
                    <td>{cash(o.sizeUsd)}</td>
                    <td>
                      <button
                        className="link-btn"
                        title={t('paperCancelOrder')}
                        onClick={() =>
                          patchPf(pf.id, (p) => ({
                            ...p,
                            orders: p.orders.filter((x) => x.id !== o.id)
                          }))
                        }
                      >
                        ✕
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}

      <div className="oc-section">
        {t('paperLive')} <InfoDot text={t('paperLiveAbout')} align="right" />
      </div>
      <div className="paper-order">
        <select className="tf-select" value={stratId} onChange={(e) => setStratId(e.target.value)}>
          <option value="">
            {strategies.length === 0 ? t('paperNoStrategy') : t('paperPickStrategy')}
          </option>
          {strategies.map((s) => (
            <option key={s.id} value={s.id}>
              {s.name}
            </option>
          ))}
        </select>
        <OrderTermsFields value={liveTerms} onChange={setLiveTerms} />
        <NumberInput
          value={liveSize}
          min={0}
          step={100}
          width={80}
          title={t('paperLiveSizeTip')}
          onChange={setLiveSize}
        />
        <button className="pill on" onClick={startLive} disabled={!stratId}>
          {t('paperStart')}
        </button>
      </div>
      <div className="wl-hint small" title={t('paperLiveForTip')}>
        {t('paperLiveFor').replace(
          '{s}',
          `${symbolLabel(providerId, symbol)} · ${timeframesOf(
            strategies.find((x) => x.id === stratId)?.rules,
            timeframe
          )}`
        )}
      </div>
      {pf.live.map((l) => (
        <div key={l.id} className="note-item">
          <div className="note-meta">
            <b>{l.name}</b>
            <span>
              {l.symbol} ·{' '}
              {timeframesOf(
                strategies.find((x) => x.id === l.strategyId)?.rules,
                l.timeframe as Timeframe
              )}{' '}
              · {l.kind} · ${l.sizeUsd}
            </span>
            <span className="note-btns">
              <button
                className="icon-btn"
                title={t('paperLiveStop')}
                onClick={() =>
                  patchPf(pf.id, (p) => ({ ...p, live: p.live.filter((x) => x.id !== l.id) }))
                }
              >
                ✕
              </button>
            </span>
          </div>
          <div className="wl-hint small">
            {t('paperStarted').replace('{d}', when(l.startedAt))} ·{' '}
            {l.lastRefresh
              ? t('paperRefreshed').replace('{d}', when(l.lastRefresh))
              : t('paperNeverRefreshed')}
          </div>
          {l.error && <div className="srv-warn">{l.error}</div>}
          <SkippedWarning n={l.skippedAt?.length ?? 0} tip={t('paperSkippedTip')} />
        </div>
      ))}
      {pf.live.length > 0 && (
        <button className="pill on" disabled={busy} onClick={() => void refreshAll()}>
          {busy ? t('paperRefreshing') : t('paperRefresh')}
        </button>
      )}

      <div className="oc-section paper-history-head">
        <span>{t('paperHistory')}</span>
        <button
          className="link-btn"
          disabled={pf.trades.length === 0}
          title={t('paperExportTip')}
          onClick={exportCsv}
        >
          {t('paperExport')}
        </button>
      </div>
      {pf.trades.length === 0 ? (
        <div className="wl-hint small">{t('paperNoTrades')}</div>
      ) : (
        <div className="h-scroll">
          <table className="oc-check-table">
            <tbody>
              {[...pf.trades]
                .sort((a, b) => b.t - a.t)
                .slice(0, SHOWN_TRADES)
                .map((tr) => (
                  <tr
                    key={tr.id}
                    title={
                      isScriptTrade(tr)
                        ? (pf.live.find((l) => l.id === tr.src)?.name ?? t('paperScript'))
                        : t('paperManual')
                    }
                  >
                    <td>{when(tr.t)}</td>
                    <td className={tr.side === 'buy' ? 'up' : 'down'}>{tr.side}</td>
                    <td>{tr.symbol}</td>
                    <td>{qtyText(tr.qty)}</td>
                    <td>@ {formatPrice(tr.price)}</td>
                    <td>{tr.src === 'manual' ? '' : isScriptTrade(tr) ? <GearIcon /> : tr.src}</td>
                    <td>
                      {/* a signal of a strategy still followed would come back at the next refresh */}
                      <button
                        className="link-btn"
                        disabled={pf.live.some((l) => l.id === tr.src)}
                        title={t('paperDelTrade')}
                        onClick={() =>
                          patchPf(pf.id, (p) => ({
                            ...p,
                            trades: p.trades.filter((x) => x.id !== tr.id)
                          }))
                        }
                      >
                        ✕
                      </button>
                    </td>
                  </tr>
                ))}
            </tbody>
          </table>
          {pf.trades.length > SHOWN_TRADES && (
            <div className="wl-hint small">
              {t('lastOf')
                .replace('{n}', String(SHOWN_TRADES))
                .replace('{m}', String(pf.trades.length))}
            </div>
          )}
        </div>
      )}

      <div className="oc-section">{t('paperChartTitle')}</div>
      <EquityCurve curves={curves} day={when} info={[t('paperChartHint')]} />
    </div>
  )
}

export default PaperPanel
