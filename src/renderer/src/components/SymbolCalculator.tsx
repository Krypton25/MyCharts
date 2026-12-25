import { forwardRef, useEffect, useMemo, useRef, useState } from 'react'
import { t } from '../i18n'
import { addToActiveWatchlist } from '../lib/watchlistStore'
import { useSymbolSearch } from '../lib/useSymbolSearch'
import {
  CALC_PROVIDER,
  ExprError,
  MAX_LEGS,
  collectSymbols,
  parseExpr,
  shortExpr
} from '../../../shared/expr'
import type { ProviderInfo } from '../../../shared/types'

interface CalculatorProps {
  providers: ProviderInfo[]
  onOpen: (providerId: string, symbol: string) => void
  onClose: () => void
}

const OPERATORS = ['+', '-', '*', '/', '(', ')']
const ALL = '' // the source select's "All" entry: every source is searched
const MAX_HITS = 8

// Builds a calculated symbol: "binance:BTCUSDT / binance:ETHUSDT".
// The expression itself is the symbol of the `calc` source, so a calculated ticker can be charted, put in a
// watchlist and watched by an alert like any other.
const SymbolCalculator = forwardRef<HTMLDivElement, CalculatorProps>(function SymbolCalculator(
  { providers, onOpen, onClose },
  outerRef
) {
  const [expr, setExpr] = useState('')
  const [source, setSource] = useState(ALL)
  const [query, setQuery] = useState('')
  const [added, setAdded] = useState<string | null>(null)
  const inputRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    inputRef.current?.focus()
  }, [])

  const searchable = useMemo(
    () => providers.filter((p) => p.available !== false && p.id !== CALC_PROVIDER),
    [providers]
  )

  // Search the chosen source, or all of them; each hit keeps its source, written into the expression
  const { results, searching } = useSymbolSearch({
    query: query.trim(),
    targets: searchable.filter((p) => source === ALL || p.id === source),
    wanted: query.trim() !== ''
  })
  const hits = results.slice(0, MAX_HITS)
  const nameOf = (id: string): string => providers.find((p) => p.id === id)?.name ?? id

  const parsed = useMemo(() => {
    const text = expr.trim()
    if (text === '') return { ok: false as const, error: '' }
    try {
      const e = parseExpr(text)
      return { ok: true as const, legs: collectSymbols(e).length, label: shortExpr(e) }
    } catch (e) {
      return { ok: false as const, error: e instanceof ExprError ? e.message : String(e) }
    }
  }, [expr])

  const append = (text: string): void => {
    setExpr((v) => (v.trim() === '' ? text : `${v.trim()} ${text}`))
    setAdded(null)
    inputRef.current?.focus()
  }

  // A symbol found: written into the expression, and the search is ready for the next one
  const take = (h: (typeof hits)[number]): void => {
    append(`${h.providerId}:${h.symbol}`)
    setQuery('')
  }

  const open = (): void => {
    if (!parsed.ok) return
    onOpen(CALC_PROVIDER, expr.trim())
    onClose()
  }

  return (
    <div className="calc-pop" ref={outerRef}>
      <div className="calc-row">
        <input
          ref={inputRef}
          className="wl-input calc-expr"
          value={expr}
          placeholder={t('calcPlaceholder')}
          spellCheck={false}
          onChange={(e) => {
            setExpr(e.target.value)
            setAdded(null)
          }}
          onKeyDown={(e) => {
            if (e.key === 'Enter') open()
            if (e.key === 'Escape') onClose()
          }}
        />
        <button className="pill" disabled={!parsed.ok} onClick={open}>
          {t('calcOpen')}
        </button>
      </div>
      <div className="calc-ops">
        {OPERATORS.map((op) => (
          <button key={op} className="pill" onClick={() => append(op)}>
            {op}
          </button>
        ))}
        <button className="pill" onClick={() => setExpr('')}>
          {t('calcClear')}
        </button>
      </div>
      <div className={'calc-state' + (parsed.ok ? ' ok' : ' bad')}>
        {parsed.ok ? `${parsed.label} · ${parsed.legs}/${MAX_LEGS}` : parsed.error || t('calcHint')}
      </div>
      <div className="calc-row">
        <select className="tf-select" value={source} onChange={(e) => setSource(e.target.value)}>
          <option value={ALL}>{t('calcAllSources')}</option>
          {searchable.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name}
            </option>
          ))}
        </select>
        <input
          className="wl-input"
          value={query}
          placeholder={t('calcSearch')}
          spellCheck={false}
          onChange={(e) => setQuery(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && hits[0]) take(hits[0])
          }}
        />
      </div>
      <div className="calc-hits">
        {searching && <div className="wl-hint small">{t('loading')}</div>}
        {hits.map((h) => (
          <button key={`${h.providerId}:${h.symbol}`} className="calc-hit" onClick={() => take(h)}>
            <span className="wl-symbol">{h.symbol}</span>
            <span className="qt-name">{h.name}</span>
            <span className="calc-hit-source">{nameOf(h.providerId)}</span>
          </button>
        ))}
      </div>
      <div className="calc-foot">
        <button
          className="pill"
          disabled={!parsed.ok}
          onClick={() => {
            if (!parsed.ok) return
            void addToActiveWatchlist(CALC_PROVIDER, expr.trim()).then((name) =>
              setAdded(name ?? t('calcAlready'))
            )
          }}
        >
          {t('calcToWatchlist')}
        </button>
        {added && <span className="wl-hint small">{added}</span>}
        <span className="wl-hint small">{t('calcNote')}</span>
      </div>
    </div>
  )
})

export default SymbolCalculator
