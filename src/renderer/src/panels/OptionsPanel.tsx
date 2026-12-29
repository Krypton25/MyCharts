import { useEffect, useMemo, useRef, useState } from 'react'
import { t, type TextKey } from '../i18n'
import Tabs from '../components/Tabs'
import { formatClock, formatExpiry, num, parseNumber } from '../lib/format'
import RefreshButton from '../components/RefreshButton'
import SymbolResults from '../components/SymbolResults'
import KeyBanner from '../components/KeyBanner'
import { EDITION } from '../../../shared/edition'
import { useMissingKeys } from '../lib/keyFeatures'
import { useProviders } from '../lib/useProviders'
import { useSymbolSearch, type Hit } from '../lib/useSymbolSearch'
import InfoDot from '../components/InfoDot'
import { OptionsSummary, OptionsVolatility } from './OptionsSummary'
import { OptionsStrategies } from './OptionsStrategies'
import { useOptionsStats } from '../lib/useOptionsStats'
import {
  expiryNear,
  expiryTags,
  nextExpiry,
  type ExpiryTag,
  type NextKind
} from '../../../shared/optionExpiry'
import { usableIv } from '../../../shared/optionStats'
import type { OptionChain, OptionQuote } from '../../../shared/marketExtras'
import type { PanelProps } from './registry'

const fmt = (v: number | undefined, digits = 2): string => (v === undefined ? '—' : num(v, digits))
const pct = (v: number | undefined): string => (v === undefined ? '—' : `${(v * 100).toFixed(1)}%`)

// Horizons offered by the "by strike" view, in days. Short horizons take the nearest expiry; from one month on the
// market concentrates on the standard monthlies and on the quarterly ones (quad witching), so those win when they
// are close enough.
const HORIZONS: { days: number; label: string; weekly: boolean }[] = [
  { days: 7, label: '1w', weekly: true },
  { days: 14, label: '2w', weekly: true },
  { days: 21, label: '3w', weekly: true },
  { days: 30, label: '1mo', weekly: false },
  { days: 61, label: '2mo', weekly: false },
  { days: 91, label: '3mo', weekly: false },
  { days: 122, label: '4mo', weekly: false },
  { days: 152, label: '5mo', weekly: false },
  { days: 183, label: '6mo', weekly: false },
  { days: 274, label: '9mo', weekly: false },
  { days: 365, label: '12mo', weekly: false },
  { days: 730, label: '2y', weekly: false }
]

type ExpiryKind = 'quarterly' | 'monthly' | 'weekly'

// Expiries are midnight UTC of the day. The standard monthly is the third Friday; in March, June, September and
// December it is the quarterly one (quad witching: futures, index options and stock options all expire).
const expiryKind = (tags: ExpiryTag[]): ExpiryKind =>
  tags.includes('QW') ? 'quarterly' : tags.includes('M') ? 'monthly' : 'weekly'
const KIND_BONUS: Record<ExpiryKind, number> = { quarterly: 0.2, monthly: 0.12, weekly: 0 } // share of the horizon
const KIND_LETTER: Record<ExpiryKind, string> = { quarterly: 'Q', monthly: 'M', weekly: 'W' }

const EXPIRY_FILTERS = ['all', 'W', 'M', 'Q', 'QW'] as const
type ExpiryFilter = (typeof EXPIRY_FILTERS)[number]
// Tabs of the panel, under the ticker: every one reads the ticker above it
type View = 'chain' | 'strike' | 'vol' | 'strategies'
const VIEWS: { id: View; label: TextKey }[] = [
  { id: 'chain', label: 'optViewChain' },
  { id: 'strike', label: 'optViewStrike' },
  { id: 'vol', label: 'optViewVol' },
  { id: 'strategies', label: 'optViewStrategies' }
]

const expiryText = (sec: number, tags: ExpiryTag[]): string => {
  return tags.length === 0 ? formatExpiry(sec) : `${formatExpiry(sec)} (${tags.join(', ')})`
}

// Expiry picker of the Chain and Strategies tabs: the list, filtered by kind (W, M, Q, QW)
function ExpiryRow({
  chain,
  current,
  filter,
  onFilter,
  onPick,
  children
}: {
  chain: OptionChain
  current: number
  filter: ExpiryFilter
  onFilter: (f: ExpiryFilter) => void
  onPick: (expiration: number) => void
  children?: React.ReactNode
}): React.JSX.Element | null {
  if (chain.expirations.length === 0) return null
  const dates = new Set(chain.expirations)
  const matches = (d: number, f: ExpiryFilter): boolean =>
    f === 'all' || expiryTags(d, dates).includes(f)
  const listed = chain.expirations.filter((d) => matches(d, filter) || d === current)
  return (
    <div className="opt-expiry-row">
      <label className="al-field">
        <span>{t('optExpiry')}</span>
        <select
          className="tf-select"
          value={String(current)}
          onChange={(e) => onPick(Number(e.target.value))}
        >
          {listed.map((d) => (
            <option key={d} value={d}>
              {expiryText(d, expiryTags(d, dates))}
            </option>
          ))}
        </select>
      </label>
      <div className="ind-btn-group" title={t('optExpiryFilterTip')}>
        {EXPIRY_FILTERS.map((f) => (
          <button
            key={f}
            className={'pill' + (filter === f ? ' on' : '')}
            onClick={() => {
              onFilter(f)
              // the selected expiry follows the filter when it does not match it
              const first = chain.expirations.find((d) => matches(d, f))
              if (first !== undefined && !matches(current, f)) onPick(first)
            }}
          >
            {f === 'all' ? t('optExpiryAll') : f}
          </button>
        ))}
      </div>
      {children}
    </div>
  )
}

const NEXT_KINDS: { kind: NextKind; label: TextKey; tip: TextKey }[] = [
  { kind: 'W', label: 'stgNextW', tip: 'stgNextWTip' },
  { kind: 'M', label: 'stgNextM', tip: 'stgNextMTip' },
  { kind: 'Q', label: 'stgNextQ', tip: 'stgNextQTip' }
]

// Strategies tab: one press selects the expiry nearest to 45 days (the usual horizon of the income and spread
// strategies) or the next weekly, monthly, quarterly one
function ExpiryJumps({
  expirations,
  current,
  onPick
}: {
  expirations: number[]
  current: number
  onPick: (expiration: number) => void
}): React.JSX.Element {
  const now = Date.now() / 1000
  const dates = new Set(expirations)
  const jumps = [
    { label: t('stgPick45'), tip: t('stgPick45Tip'), target: expiryNear(expirations, 45, now) },
    ...NEXT_KINDS.map((n) => ({
      label: t(n.label),
      tip: t(n.tip),
      target: nextExpiry(expirations, n.kind, now)
    }))
  ]
  return (
    <div className="opt-jumps">
      {jumps.map(({ label, tip, target }) => (
        <button
          key={label}
          className={'pill' + (target === current ? ' on' : '')}
          disabled={target === undefined}
          title={
            target === undefined
              ? t('stgNextNone')
              : `${expiryText(target, expiryTags(target, dates))}\n${tip}`
          }
          onClick={() => target !== undefined && onPick(target)}
        >
          {label}
        </button>
      ))}
    </div>
  )
}

const nearestStrike = (rows: OptionQuote[], strike: number): OptionQuote | undefined =>
  rows.length === 0
    ? undefined
    : rows.reduce((best, r) =>
        Math.abs(r.strike - strike) < Math.abs(best.strike - strike) ? r : best
      )

// One side of the chain
function Side({
  rows,
  side,
  spot,
  title
}: {
  rows: OptionQuote[]
  side: 'calls' | 'puts'
  spot?: number
  title: string
}): React.JSX.Element {
  return (
    <>
      <div className="opt-side-title">{title}</div>
      <div className="h-scroll">
        <table className="qt opt-table opt-fill">
          <thead>
            <tr>
              <th>{t('optStrike')}</th>
              <th>{t('optLast')}</th>
              <th>{t('optBid')}</th>
              <th>{t('optAsk')}</th>
              <th>{t('optVol')}</th>
              <th>{t('optOi')}</th>
              <th>{t('optIv')}</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => {
              const itm =
                spot === undefined
                  ? r.inTheMoney === true
                  : side === 'calls'
                    ? r.strike < spot
                    : r.strike > spot
              return (
                <tr key={r.contractSymbol ?? r.strike} className={itm ? 'opt-itm' : ''}>
                  <td className="opt-strike">{fmt(r.strike)}</td>
                  <td>{fmt(r.lastPrice)}</td>
                  <td>{fmt(r.bid)}</td>
                  <td>{fmt(r.ask)}</td>
                  <td>{fmt(r.volume, 0)}</td>
                  <td>{fmt(r.openInterest, 0)}</td>
                  {/* market closed: the source writes next to zero, which is no volatility */}
                  <td>{pct(usableIv(r.impliedVolatility) ? r.impliedVolatility : undefined)}</td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
    </>
  )
}

interface StrikeRow {
  expiration: number
  label: string
  kind: ExpiryKind
  call?: OptionQuote
  put?: OptionQuote
}

// Open interest of every strike near the one asked about, added over the expiries already fetched
interface Popular {
  strike: number
  calls: number
  puts: number
}
function popularNear(chains: OptionChain[], strike: number, exclude: number): Popular[] {
  const byStrike = new Map<number, Popular>()
  for (const ch of chains) {
    for (const [rows, key] of [
      [ch.calls, 'calls'],
      [ch.puts, 'puts']
    ] as const) {
      for (const r of rows) {
        if (Math.abs(r.strike - strike) / strike > 0.12 || Math.abs(r.strike - exclude) < 1e-9)
          continue
        const at = byStrike.get(r.strike) ?? { strike: r.strike, calls: 0, puts: 0 }
        at[key] += r.openInterest ?? 0
        byStrike.set(r.strike, at)
      }
    }
  }
  // the biggest open interest wins, but a strike far from the one asked about counts for less
  const score = (p: Popular): number =>
    (p.calls + p.puts) * (1 - Math.abs(p.strike - strike) / strike / 0.24)
  const ranked = [...byStrike.values()]
    .filter((p) => p.calls + p.puts > 0)
    .sort((a, b) => score(b) - score(a))
  const out: Popular[] = []
  for (const p of ranked) {
    if (out.length < 2 && out.every((o) => Math.abs(o.strike - p.strike) > 1e-9)) out.push(p)
  }
  return out.sort((a, b) => a.strike - b.strike)
}

// The expiries of one strike, one row each (the strike used can differ a little from one expiry to the next: ≈)
function StrikeTable({ rows, used }: { rows: StrikeRow[]; used: number }): React.JSX.Element {
  return (
    <div className="h-scroll">
      <table className="qt opt-table opt-fill">
        <thead>
          <tr>
            <th className="opt-first">{t('optExpiry')}</th>
            <th>C {t('optLast')}</th>
            <th>C {t('optOi')}</th>
            <th>P {t('optLast')}</th>
            <th>P {t('optOi')}</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => {
            const other = (r.call?.strike ?? r.put?.strike ?? used) !== used
            return (
              <tr key={r.expiration} className={r.kind === 'quarterly' ? 'opt-quarterly' : ''}>
                <td
                  className="opt-strike opt-first"
                  title={t(
                    r.kind === 'quarterly'
                      ? 'optKindQ'
                      : r.kind === 'monthly'
                        ? 'optKindM'
                        : 'optKindW'
                  )}
                >
                  {r.label} · {formatExpiry(r.expiration)}{' '}
                  <span className="opt-kind">{KIND_LETTER[r.kind]}</span>
                  {other && (
                    <span className="opt-kind"> ≈{fmt(r.call?.strike ?? r.put?.strike)}</span>
                  )}
                </td>
                <td>{fmt(r.call?.lastPrice)}</td>
                <td>{fmt(r.call?.openInterest, 0)}</td>
                <td>{fmt(r.put?.lastPrice)}</td>
                <td>{fmt(r.put?.openInterest, 0)}</td>
              </tr>
            )
          })}
        </tbody>
      </table>
    </div>
  )
}

// One strike followed across the expiries: what it is worth and how much is open at each horizon.
function ByStrike({
  symbol,
  chain,
  strike,
  onPick
}: {
  symbol: string
  chain: OptionChain
  strike: number
  onPick: (strike: number) => void
}): React.JSX.Element {
  const [chains, setChains] = useState<OptionChain[]>([])
  const [busy, setBusy] = useState(false)

  // For each horizon, the expiry the market actually trades: nearest for the weeks; for the months the standard
  // monthly or quarterly one when it is within a fifth of the horizon, else the nearest. Each one is taken once.
  const wanted = useMemo(() => {
    const now = Date.now() / 1000
    const dates = new Set(chain.expirations)
    const kindOf = (e: number): ExpiryKind => expiryKind(expiryTags(e, dates))
    const out: { expiration: number; label: string; kind: ExpiryKind }[] = []
    for (const h of HORIZONS) {
      const target = now + h.days * 86400
      let best: number | null = null
      let bestScore = Infinity
      for (const e of chain.expirations) {
        if (out.some((o) => o.expiration === e)) continue
        const kind = kindOf(e)
        const distance = Math.abs(e - target) / 86400
        // a bonus, in days, for the expiries that carry the open interest
        const bonus = h.weekly ? 0 : KIND_BONUS[kind] * h.days
        const score = distance - bonus
        if (score < bestScore) {
          bestScore = score
          best = e
        }
      }
      if (best !== null) out.push({ expiration: best, label: h.label, kind: kindOf(best) })
    }
    return out.sort((a, b) => a.expiration - b.expiration)
  }, [chain.expirations])

  useEffect(() => {
    let cancelled = false
    setBusy(true)
    setChains([])
    void (async () => {
      const got: OptionChain[] = []
      // One request per expiry, one after the other: Equities does not take a whole chain in one go
      for (const w of wanted) {
        const res = await window.api.optionChain(symbol, w.expiration)
        if (cancelled) return
        if (!res.ok) continue
        got.push(res.chain)
        setChains([...got])
      }
      setBusy(false)
    })()
    return () => {
      cancelled = true
    }
  }, [symbol, wanted])
  const rows = useMemo(
    () =>
      wanted.flatMap((w): StrikeRow[] => {
        const c = chains.find((x) => x.expiration === w.expiration)
        return c
          ? [{ ...w, call: nearestStrike(c.calls, strike), put: nearestStrike(c.puts, strike) }]
          : []
      }),
    [wanted, chains, strike]
  )

  const used = rows[0]?.call?.strike ?? rows[0]?.put?.strike ?? strike
  const popular = useMemo(
    () => (busy ? [] : popularNear(chains, strike, used)),
    [busy, chains, strike, used]
  )

  return (
    <div className="opt-body">
      <div className="opt-alt">
        <div className="opt-alt-head opt-main-head">
          <b>
            {t('optStrike')} {fmt(used)}
          </b>
          {rows.length > 0 && (
            <span className="opt-kind">
              C {t('optOi')}{' '}
              {fmt(
                rows.reduce((a, r) => a + (r.call?.openInterest ?? 0), 0),
                0
              )}{' '}
              · P {t('optOi')}{' '}
              {fmt(
                rows.reduce((a, r) => a + (r.put?.openInterest ?? 0), 0),
                0
              )}
            </span>
          )}
        </div>
        <StrikeTable rows={rows} used={used} />
      </div>
      {busy && <div className="wl-hint small">{t('loading')}</div>}
      {popular.length > 0 && (
        <>
          <div className="oc-label opt-suggest-title">
            {t('optSuggest')} <InfoDot text={t('optSuggestTip')} align="right" />
          </div>
          {popular.map((p) => (
            <div key={p.strike} className="opt-alt">
              <button
                className="opt-alt-head"
                onClick={() => onPick(p.strike)}
                title={t('optSuggestPick')}
              >
                <b>
                  {t('optStrike')} {fmt(p.strike)}
                </b>
                <span className="opt-kind">
                  C {t('optOi')} {fmt(p.calls, 0)} · P {t('optOi')} {fmt(p.puts, 0)}
                </span>
              </button>
              <StrikeTable
                used={p.strike}
                rows={rows.map((r, k) => ({
                  ...r,
                  call: nearestStrike(chains[k]?.calls ?? [], p.strike),
                  put: nearestStrike(chains[k]?.puts ?? [], p.strike)
                }))}
              />
            </div>
          ))}
        </>
      )}
    </div>
  )
}

const OPTION_KINDS = ['EQUITY', 'ETF', 'INDEX']
const hasOptions = (h: Hit): boolean => !h.quoteType || OPTION_KINDS.includes(h.quoteType)

// Ticker search of the panel: Equities matches as you type, Enter takes what is typed
function OptionsSearch({ onPick }: { onPick: (symbol: string) => void }): React.JSX.Element {
  const [text, setText] = useState('')
  const [open, setOpen] = useState(false)
  const providers = useProviders()
  const listRef = useRef<HTMLDivElement>(null)
  const query = text.trim()
  const { results, active, setActive, keys, searching, error, unanswered } = useSymbolSearch({
    query,
    targets: providers.filter((p) => p.id === EDITION.optionSource),
    accept: hasOptions,
    wanted: query !== '',
    listRef
  })
  const pick = (symbol: string): void => {
    if (!symbol) return
    onPick(symbol.toUpperCase())
    setText('')
    setOpen(false)
  }
  return (
    <div className="opt-search">
      <input
        type="text"
        value={text}
        placeholder={t('optSearchPlaceholder')}
        spellCheck={false}
        onChange={(e) => {
          setText(e.target.value)
          setOpen(true)
        }}
        onFocus={() => setOpen(true)}
        onBlur={() => setOpen(false)}
        onKeyDown={(e) => {
          if (keys(e, (hit) => pick(hit?.symbol ?? query))) return
          if (e.key === 'Escape') setOpen(false)
        }}
      />
      {open && query !== '' && (
        <div className="opt-search-list">
          <SymbolResults
            results={results}
            active={active}
            setActive={setActive}
            searching={searching}
            error={error}
            unanswered={unanswered}
            providers={providers}
            onPick={(hit) => pick(hit.symbol)}
            listRef={listRef}
          />
        </div>
      )}
    </div>
  )
}

// Options chain of the symbol on the chart (Equities, no key), or of the ticker searched in the panel. US listed names mostly.
function Options({ symbol: chartSymbol }: PanelProps): React.JSX.Element {
  const [own, setOwn] = useState<string | null>(null) // ticker searched in the panel (null: the chart's)
  const symbol = own ?? chartSymbol
  const [answer, setAnswer] = useState<{
    symbol: string
    chain: OptionChain | null
    error: string | null
    at: number
  } | null>(null)
  // the chain of another ticker is never shown under the name of this one
  const mine = answer?.symbol === symbol ? answer : null
  const chain = mine?.chain ?? null
  const error = mine?.error ?? null
  const [busy, setBusy] = useState(false)
  const [turn, setTurn] = useState(0) // another one: asked again
  // the expiry picked for this ticker (null: the nearest one)
  const [wanted, setWanted] = useState<{ symbol: string; expiration: number } | null>(null)
  const expiration = wanted?.symbol === symbol ? wanted.expiration : null
  const setExpiration = (e: number): void => setWanted({ symbol, expiration: e })
  const [sides, setSides] = useState<('calls' | 'puts')[]>(['calls', 'puts'])
  const [nearOnly, setNearOnly] = useState(true)
  const [expiryFilter, setExpiryFilter] = useState<ExpiryFilter>('all')
  const [view, setView] = useState<View>('chain')
  const [strikeText, setStrikeText] = useState('')
  useEffect(() => setStrikeText(''), [symbol])

  useEffect(() => {
    if (!symbol) return
    let cancelled = false
    setBusy(true)
    void window.api.optionChain(symbol, expiration ?? undefined).then((res) => {
      if (cancelled) return
      setBusy(false)
      setAnswer({
        symbol,
        chain: res.ok ? res.chain : null,
        error: res.ok ? null : res.error,
        at: Date.now()
      })
    })
    return () => {
      cancelled = true
    }
  }, [symbol, expiration, turn])

  // Around the money: the twenty strikes on each side are what anyone actually reads
  const shown = useMemo(() => {
    if (!chain) return { calls: [], puts: [] }
    const spot = chain.underlyingPrice
    const cut = (rows: OptionQuote[]): OptionQuote[] => {
      if (!nearOnly || spot === undefined || rows.length <= 40) return rows
      let best = 0
      for (let i = 1; i < rows.length; i++) {
        if (Math.abs(rows[i].strike - spot) < Math.abs(rows[best].strike - spot)) best = i
      }
      return rows.slice(Math.max(0, best - 20), best + 21)
    }
    return { calls: cut(chain.calls), puts: cut(chain.puts) }
  }, [chain, nearOnly])

  // Volatility tab (tiles and term structure): the expiries of the next two months (the chain of another symbol is not used)
  // (ten requests: only while that tab is open)
  const stats = useOptionsStats(symbol, view === 'vol' ? chain?.expirations : undefined)

  const toggleSide = (side: 'calls' | 'puts'): void =>
    setSides(
      sides.includes(side)
        ? sides.length === 1
          ? sides
          : sides.filter((s) => s !== side)
        : [...sides, side]
    )

  const strike = parseNumber(strikeText) ?? 0
  const strikeOk = strike > 0

  return (
    <div className="opt">
      <div className="opt-search-row">
        <OptionsSearch onPick={setOwn} />
        {own !== null && (
          <button
            type="button"
            className="pill"
            title={t('optFollowChartTip')}
            onClick={() => setOwn(null)}
          >
            ↺ {chartSymbol}
          </button>
        )}
      </div>
      <div className="wl-toolbar">
        <span className="wl-title">{symbol}</span>
        {chain?.underlyingPrice !== undefined && (
          <span className="oc-label">{fmt(chain.underlyingPrice)}</span>
        )}
        <InfoDot text={t('optSource')} align="right" />
        {mine && <span className="wl-status">{formatClock(mine.at)}</span>}
        <RefreshButton busy={busy} disabled={!symbol} onClick={() => setTurn((n) => n + 1)} />
      </div>
      <Tabs
        className="opt-tabs"
        value={view}
        options={VIEWS.map((v) => ({ value: v.id, label: t(v.label) }))}
        onChange={setView}
      />
      {view === 'strike' && (
        <div className="wl-toolbar">
          <label className="al-field">
            <span className="st-label">{t('optStrike')}</span>
            <input
              className="wl-input"
              style={{ width: 90 }}
              inputMode="decimal"
              placeholder={chain?.underlyingPrice !== undefined ? fmt(chain.underlyingPrice) : ''}
              value={strikeText}
              onChange={(e) => setStrikeText(e.target.value)}
            />
          </label>
          <InfoDot text={t('optStrikeTip')} align="right" />
        </div>
      )}
      {(view === 'chain' || view === 'strategies') && chain && (
        <ExpiryRow
          chain={chain}
          current={expiration ?? chain.expiration}
          filter={expiryFilter}
          onFilter={setExpiryFilter}
          onPick={setExpiration}
        >
          {view === 'strategies' && (
            <ExpiryJumps
              expirations={chain.expirations}
              current={expiration ?? chain.expiration}
              onPick={(e) => {
                setExpiryFilter('all')
                setExpiration(e)
              }}
            />
          )}
        </ExpiryRow>
      )}
      {view === 'chain' && chain && (
        <>
          <div className="wl-toolbar">
            <div className="ind-btn-group">
              {(['calls', 'puts'] as const).map((s) => (
                <button
                  key={s}
                  className={'pill' + (sides.includes(s) ? ' on' : '')}
                  onClick={() => toggleSide(s)}
                >
                  {t(s === 'calls' ? 'optCalls' : 'optPuts')}
                </button>
              ))}
            </div>
            <div className="ind-btn-group">
              <button
                className={'pill' + (nearOnly ? ' on' : '')}
                onClick={() => setNearOnly(true)}
              >
                {t('optNear')}
              </button>
              <button
                className={'pill' + (nearOnly ? '' : ' on')}
                onClick={() => setNearOnly(false)}
              >
                {t('optAll')}
              </button>
            </div>
          </div>
        </>
      )}
      {error !== null && <div className="wl-error">{error}</div>}
      {chain === null && error === null && <div className="wl-hint small">{t('loading')}</div>}
      {chain !== null &&
        view === 'strike' &&
        (strikeOk ? (
          <ByStrike
            symbol={symbol}
            chain={chain}
            strike={strike}
            onPick={(s) => setStrikeText(String(s))}
          />
        ) : (
          <div className="wl-hint small">{t('optStrikeAsk')}</div>
        ))}
      {chain?.symbol === symbol && view === 'vol' && (
        <div className="opt-body">
          <OptionsSummary stats={stats} spot={chain.underlyingPrice} />
          <OptionsVolatility stats={stats} spot={chain.underlyingPrice} />
        </div>
      )}
      {chain?.symbol === symbol && view === 'strategies' && (
        <OptionsStrategies
          chain={chain}
          onExpiry={(e) => {
            setExpiryFilter('all')
            setExpiration(e)
          }}
        />
      )}
      {chain !== null && view === 'chain' && (
        <div className="opt-body">
          {sides.includes('calls') && (
            <Side
              rows={shown.calls}
              side="calls"
              spot={chain.underlyingPrice}
              title={t('optCalls')}
            />
          )}
          {sides.includes('puts') && (
            <Side rows={shown.puts} side="puts" spot={chain.underlyingPrice} title={t('optPuts')} />
          )}
        </div>
      )}
    </div>
  )
}

// Without the key this edition asks for, the panel says what it would show (nothing is asked from the source)
function OptionsPanel(props: PanelProps): React.JSX.Element {
  return useMissingKeys('options') ? <KeyBanner feature="options" /> : <Options {...props} />
}

export default OptionsPanel
