import { useEffect, useMemo, useState } from 'react'
import { t, type TextKey } from '../i18n'
import { formatDay, formatExpiry, num, timeLeft } from '../lib/format'
import { useAppearance } from '../lib/appearance'
import InfoDot from '../components/InfoDot'
import { PayoffChart } from '../components/PayoffChart'
import { expectedMove, secondsToExpiry } from '../../../shared/optionStats'
import { farExpiry } from '../../../shared/optionExpiry'
import { probBelow, probabilityOfProfit, type PriceModel } from '../../../shared/optionPayoff'
import {
  CONTRACT_SIZE,
  STRATEGY_GROUPS,
  buildStrategies,
  type Strategy,
  type StrategyGroup,
  type StrategyId,
  type StrategyLeg
} from '../../../shared/optionStrategies'
import { earningsMoves, moveStats, type EarningsMove } from '../../../shared/earningsMoves'
import type { OptionChain } from '../../../shared/marketExtras'

// Per share → per lot, in dollars: $1,234
const lot = (perShare: number): string => `$${num(Math.round(Math.abs(perShare) * CONTRACT_SIZE))}`

const pctText = (v: number, digits = 1): string => `${num(v * 100, digits)}%`

const cap = (id: StrategyId): string => id.charAt(0).toUpperCase() + id.slice(1)
const text = (prefix: 'stgName' | 'stgBias' | 'stgWhen' | 'stgStrikes', id: StrategyId): string =>
  t(`${prefix}${cap(id)}` as TextKey)

const GROUP_LABEL: Record<StrategyGroup, TextKey> = {
  income: 'stgGroupIncome',
  directional: 'stgGroupDirectional',
  volatility: 'stgGroupVolatility',
  unusual: 'stgGroupUnusual'
}

// Colour of the bias chip
const BIAS_TONE: Record<StrategyId, 'up' | 'flat' | 'vol'> = {
  coveredCall: 'flat',
  diagonalCall: 'up',
  cashSecuredPut: 'up',
  marriedPut: 'up',
  collar: 'flat',
  callDebitSpread: 'up',
  putCreditSpread: 'up',
  ironCondor: 'flat',
  shortStraddle: 'flat',
  longStraddle: 'vol',
  farStrangle: 'vol',
  steppedSpread: 'up'
}

// Strategies outside the usual lists: a tag says so next to the name
const TAG: Partial<Record<StrategyId, { label: TextKey; tip: TextKey }>> = {
  farStrangle: { label: 'stgUnusual', tip: 'stgUnusualTip' },
  steppedSpread: { label: 'stgUnofficial', tip: 'stgUnofficialTip' }
}

function LegLine({ leg }: { leg: StrategyLeg }): React.JSX.Element {
  const what =
    leg.kind === 'shares'
      ? t('stgShares')
      : `1 ${t(leg.kind === 'call' ? 'stgCall' : 'stgPut')} ${num(leg.strike as number)}`
  return (
    <li className={'stg-leg ' + leg.action}>
      <span className="stg-action">{t(leg.action === 'buy' ? 'stgBuy' : 'stgSell')}</span>
      <span className="stg-what">{what}</span>
      {leg.expiration !== undefined && (
        <span className="opt-kind">{formatExpiry(leg.expiration)}</span>
      )}
      <span className="stg-price">@ {num(leg.price)}</span>
      {leg.delta !== undefined && <span className="opt-kind">Δ{num(leg.delta, 2)}</span>}
    </li>
  )
}

function Figure({
  label,
  value,
  tone,
  tip
}: {
  label: string
  tip?: string
  value: string
  tone?: 'up' | 'down'
}): React.JSX.Element {
  return (
    <div className="stg-fig">
      <span>
        {label}
        {tip && <InfoDot text={tip} align="right" />}
      </span>
      <b className={tone}>{value}</b>
    </div>
  )
}

// Next report of the company: null = not known (or a fund, an index: none)
function useNextReport(symbol: string): number | null {
  const [found, setFound] = useState<{ symbol: string; time: number } | null>(null)
  useEffect(() => {
    if (/[=^]/.test(symbol)) return
    let cancelled = false
    void window.api.calendar
      .earnings([symbol])
      .then((res) => {
        const time = res.ok ? res.events.find((e) => e.symbol === symbol)?.time : undefined
        if (!cancelled && time !== undefined) setFound({ symbol, time })
      })
      .catch(() => undefined)
    return () => {
      cancelled = true
    }
  }, [symbol])
  return found?.symbol === symbol && found.time > Date.now() ? found.time : null
}

// How the price moved after the past reports: undefined while it loads, null when it could not be read
function usePastMoves(symbol: string): EarningsMove[] | null | undefined {
  const [got, setGot] = useState<{ symbol: string; moves: EarningsMove[] | null } | null>(null)
  useEffect(() => {
    let cancelled = false
    const read = async (): Promise<EarningsMove[] | null> => {
      const res = await window.api.calendar.releases(symbol)
      if (!res.ok) return null
      if (res.releases.length === 0) return []
      const day = await window.api.getCandles({ providerId: 'equities', symbol, timeframe: '1d' })
      return day.ok ? earningsMoves(res.releases, day.candles, Date.now() / 1000) : null
    }
    void read()
      .catch(() => null)
      .then((moves) => !cancelled && setGot({ symbol, moves }))
    return () => {
      cancelled = true
    }
  }, [symbol])
  return got?.symbol === symbol ? got.moves : undefined
}

// The past moves next to what the strangle needs, one chip per report
function PastMoves({
  symbol,
  down,
  up
}: {
  symbol: string
  down: number
  up: number
}): React.JSX.Element | null {
  const moves = usePastMoves(symbol)
  if (moves === undefined) return null
  const stats = moves && moveStats(moves, down, up)
  if (!moves || !stats) return <p>{t(moves ? 'stgPastNone' : 'stgPastError')}</p>
  const n = String(moves.length)
  return (
    <>
      <p>
        {t('stgPast')
          .replaceAll('{n}', n)
          .replace('{median}', pctText(stats.median))
          .replace('{largest}', pctText(stats.largest))
          .replace('{beyond}', String(stats.beyond))}{' '}
        <InfoDot text={t('stgPastTip')} align="right" />
      </p>
      <div className="stg-past">
        {moves.map((m) => (
          <span key={m.day} className={m.pct >= 0 ? 'up' : 'down'} title={formatExpiry(m.day)}>
            {(m.pct >= 0 ? '+' : '') + pctText(m.pct)}
          </span>
        ))}
      </div>
    </>
  )
}

// Chain of the far expiry that the diagonal needs, asked once the tab shows an expiry that has one
function useFarChain(chain: OptionChain): { far?: OptionChain; exists: boolean } {
  const [got, setGot] = useState<OptionChain | null>(null)
  const { symbol, expiration, expirations } = chain
  const wanted = useMemo(
    () => farExpiry(expirations, expiration, Date.now() / 1000),
    [expirations, expiration]
  )
  useEffect(() => {
    if (wanted === undefined) return
    let cancelled = false
    void window.api.optionChain(symbol, wanted).then((res) => {
      if (!cancelled && res.ok) setGot(res.chain)
    })
    return () => {
      cancelled = true
    }
  }, [symbol, wanted])
  return {
    far: got?.symbol === symbol && got.expiration === wanted ? got : undefined,
    exists: wanted !== undefined
  }
}

// Far strangle: does the expiry include the next report, how far the price must go against what the options price
// in, and how often both legs end worthless
function StrangleNote({
  s,
  chain,
  model,
  movePct,
  report,
  onExpiry
}: {
  s: Strategy
  chain: OptionChain
  model?: PriceModel
  movePct?: number
  report: number | null
  onExpiry: (expiration: number) => void
}): React.JSX.Element {
  const covers = (e: number): boolean => report !== null && secondsToExpiry(e, report / 1000) > 0
  const spot = chain.underlyingPrice as number
  const [call, put] = s.legs.map((l) => l.strike as number)
  const [down, up] = s.breakevens.map((b) => b / spot - 1)
  const worthless = model && probBelow(model, call) - probBelow(model, put)
  const next = covers(chain.expiration) ? undefined : chain.expirations.find(covers)
  return (
    <div className="stg-note">
      <p>
        {report === null
          ? t('stgReportUnknown')
          : t(covers(chain.expiration) ? 'stgReportIn' : 'stgReportOut').replace(
              '{date}',
              formatDay(report)
            )}{' '}
        {next !== undefined && (
          <button className="pill" onClick={() => onExpiry(next)}>
            {t('stgReportPick').replace('{date}', formatExpiry(next))}
          </button>
        )}
      </p>
      <p>
        {t('stgNeeds')
          .replace('{down}', pctText(down))
          .replace('{up}', `+${pctText(up)}`)}
        {movePct !== undefined && ' ' + t('stgPricedIn').replace('{em}', pctText(movePct))}
      </p>
      <PastMoves symbol={chain.symbol} down={down} up={up} />
      {worthless !== undefined && <p>{t('stgWorthless').replace('{p}', pctText(worthless, 0))}</p>}
    </div>
  )
}

// Spread entered in two steps: what the second one needs
function LaterNote({ s, spot }: { s: Strategy; spot: number }): React.JSX.Element | null {
  if (!s.later) return null
  const { leg, trigger } = s.later
  const width = (leg.strike as number) - (s.legs[0].strike as number)
  return (
    <div className="stg-note">
      <p>
        {t('stgLater')
          .replace('{strike}', num(leg.strike as number))
          .replace('{price}', num(leg.price))
          .replace('{trigger}', num(trigger))
          .replace('{pct}', pctText(trigger / spot - 1))}
      </p>
      <p>{t('stgLaterThen').replace('{max}', lot(width))}</p>
    </div>
  )
}

function StrategyCard({
  s,
  horizon,
  spot,
  move,
  model,
  children
}: {
  s: Strategy
  horizon: number
  spot: number
  move: number
  model?: PriceModel
  children?: React.ReactNode
}): React.JSX.Element {
  const tag = TAG[s.id]
  const est = s.estimated ? '≈ ' : ''
  const pop = useMemo(
    () => model && probabilityOfProfit({ legs: s.legs, net: s.net, horizon }, model),
    [s, horizon, model]
  )
  return (
    <div className="stg-card">
      <div className="stg-head">
        <b>
          {text('stgName', s.id)}
          {tag && (
            <span className="stg-tag" title={t(tag.tip)}>
              {t(tag.label)}
            </span>
          )}
        </b>
        <span className={'stg-bias ' + BIAS_TONE[s.id]}>{text('stgBias', s.id)}</span>
      </div>
      <ul className="stg-legs">
        {s.legs.map((l, i) => (
          <LegLine key={i} leg={l} />
        ))}
      </ul>
      <div className="stg-figs">
        <Figure label={t(s.net >= 0 ? 'stgNetCredit' : 'stgNetDebit')} value={lot(s.net)} />
        <Figure
          label={t('stgMaxProfit')}
          value={
            s.maxProfit === Infinity
              ? t('stgUnlimited')
              : est + (s.maxProfit < 0 ? '−' : '') + lot(s.maxProfit)
          }
          tone="up"
        />
        <Figure
          label={t('stgMaxLoss')}
          value={s.maxLoss === Infinity ? t('stgUnlimited') : lot(s.maxLoss)}
          tone="down"
        />
        <Figure
          label={t('stgBreakeven')}
          value={
            s.breakevens.length === 0 ? '—' : est + s.breakevens.map((b) => num(b)).join(' / ')
          }
        />
        {s.capital !== undefined && <Figure label={t('stgCapital')} value={lot(s.capital)} />}
        <Figure
          label={t('stgPop')}
          value={pop === undefined ? '—' : `≈ ${pctText(pop, 0)}`}
          tip={t('stgPopTip')}
        />
      </div>
      <PayoffChart s={s} horizon={horizon} spot={spot} move={move} />
      {s.costAboveWidth && <div className="stg-warn">⚠ {t('stgCostAboveWidth')}</div>}
      {s.estimated && <div className="stg-note">{t('stgEstimated')}</div>}
      {children}
      <div className="stg-why">
        <b>{t('stgWhen')}</b> {text('stgWhen', s.id)}
      </div>
      <div className="stg-why">
        <b>{t('stgStrikes')}</b> {text('stgStrikes', s.id)}
      </div>
    </div>
  )
}

// Strategies tab: the classic strategies of the expiry shown, grouped, with their legs and figures at expiry
export function OptionsStrategies({
  chain,
  onExpiry
}: {
  chain: OptionChain
  onExpiry: (expiration: number) => void
}): React.JSX.Element {
  const now = Date.now() / 1000
  const { upColor, downColor } = useAppearance() // the figures wear the candles' colours, like the charts
  const { far, exists } = useFarChain(chain)
  const report = useNextReport(chain.symbol)
  const { strategies, model, lastTrades } = useMemo(
    () => buildStrategies(chain, Date.now() / 1000, far),
    [chain, far]
  )
  const spot = chain.underlyingPrice
  const em = spot === undefined ? undefined : expectedMove(chain, spot, now)
  const seconds = secondsToExpiry(chain.expiration, now)
  // one standard deviation until the expiry: the least width of the charts
  const move =
    model !== undefined
      ? model.spot * model.iv * Math.sqrt(model.years)
      : (em?.move ?? (spot ?? 0) * 0.1)
  return (
    <div
      className="opt-body stg"
      style={{ '--stg-up': upColor, '--stg-down': downColor } as React.CSSProperties}
    >
      <div className="stg-intro">
        {t('stgIntro')} <InfoDot text={t('stgPricesTip')} align="right" />
      </div>
      {spot !== undefined && (
        <div className="stg-context">
          {t('stgContext')
            .replace('{spot}', num(spot))
            .replace('{date}', formatExpiry(chain.expiration))
            .replace('{left}', timeLeft(seconds))
            .replace('{em}', em ? `${num(em.move)} (${num(em.pct * 100, 1)}%)` : '—')
            .replace('{iv}', model === undefined ? '—' : pctText(model.iv))}
        </div>
      )}
      {lastTrades && <div className="wl-hint small">{t('stgLastTrades')}</div>}
      {seconds < 3 * 86400 && strategies.length > 0 && (
        <div className="wl-hint small">{t('stgShort')}</div>
      )}
      {strategies.length === 0 ? (
        <div className="wl-hint small">{t('stgNone')}</div>
      ) : (
        STRATEGY_GROUPS.map((g) => {
          const list = strategies.filter((s) => s.group === g.group)
          return list.length === 0 ? null : (
            <section key={g.group} className="stg-group">
              <div className="oc-label opt-suggest-title">{t(GROUP_LABEL[g.group])}</div>
              <div className="stg-grid">
                {list.map((s) => (
                  <StrategyCard
                    key={s.id}
                    s={s}
                    horizon={chain.expiration}
                    spot={spot as number}
                    move={move}
                    model={model}
                  >
                    {s.id === 'farStrangle' && (
                      <StrangleNote
                        s={s}
                        chain={chain}
                        model={model}
                        movePct={em?.pct}
                        report={report}
                        onExpiry={onExpiry}
                      />
                    )}
                    {s.later && spot !== undefined && <LaterNote s={s} spot={spot} />}
                  </StrategyCard>
                ))}
              </div>
              {g.group === 'income' && !exists && (
                <div className="wl-hint small">{t('stgNoFar')}</div>
              )}
            </section>
          )
        })
      )}
    </div>
  )
}
