import KeyBanner from './KeyBanner'
import SearchUnanswered from './SearchUnanswered'
import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { onAction } from '../lib/actions'
import { requestCompare } from '../lib/useCompare'
import { useKeepInView } from '../lib/useKeepInView'
import { usePhone } from '../lib/usePhone'
import { viewHeight } from '../lib/viewport'
import { keyOf, useShortcutsVersion } from '../lib/keymap'
import { withKeys } from '../lib/shortcutHints'
import { t } from '../i18n'
import type { ProviderInfo } from '../../../shared/types'
import SourcePills, { toggleSource } from './SourcePills'
import { useSymbolSearch } from '../lib/useSymbolSearch'
import { CRYPTO_SOURCES } from '../lib/calendarMarks'

interface SymbolSearchProps {
  providers: ProviderInfo[]
  providerId: string // source of the symbol currently shown on the chart
  symbol: string // symbol currently shown on the chart
  onSelect: (providerId: string, symbol: string) => void
  autoFocus?: boolean // in a box opened by a click: typing goes there at once
}

const NO_FILTERS: Record<string, string> = {} // stable object (a new one at each render would retrigger effects)

// The part of `text` that matches `query` is wrapped in <mark>
function highlight(text: string, query: string): React.ReactNode {
  const q = query.trim().toLowerCase()
  if (!q) return text
  const i = text.toLowerCase().indexOf(q)
  if (i < 0) return text
  return (
    <>
      {text.slice(0, i)}
      <mark>{text.slice(i, i + q.length)}</mark>
      {text.slice(i + q.length)}
    </>
  )
}

function SymbolSearch({
  providers,
  providerId,
  symbol,
  onSelect,
  autoFocus
}: SymbolSearchProps): React.JSX.Element {
  const [text, setText] = useState(symbol)
  const [open, setOpen] = useState(false)
  const [typed, setTyped] = useState(false) // the text was typed by the user (a search is wanted), not set by the code
  const [sources, setSources] = useState<string[]>([]) // sources chosen (several allowed); empty = all
  // Chosen filter values, per source (kept while the app is open)
  const [filterState, setFilterState] = useState<Record<string, Record<string, string>>>({})
  const dropRef = useRef<HTMLDivElement>(null)
  const inputRef = useRef<HTMLInputElement>(null)
  // the "/" shortcut
  useEffect(
    () =>
      onAction((id) => {
        if (id !== 'focusSearch') return
        inputRef.current?.focus()
        inputRef.current?.select()
      }),
    []
  )
  const phone = usePhone()
  useShortcutsVersion() // the tooltip names the key
  useKeepInView(dropRef, open && !phone)

  // Source buttons on two rows: everything else, then the crypto sources
  const cryptoSources = providers.filter((p) => CRYPTO_SOURCES.has(p.id))
  const otherSources = providers.filter((p) => !CRYPTO_SOURCES.has(p.id))
  const searchable = providers.filter((p) => p.available !== false)
  const single = sources.length === 1 ? (providers.find((p) => p.id === sources[0]) ?? null) : null // the filters of a source need exactly one source
  const filters = single?.searchFilters ?? [] // the filters of a source are offered once it is chosen
  const values = (single && filterState[single.id]) || NO_FILTERS
  const hasActiveFilter = Object.values(values).some((v) => v !== '')
  const nameOf = (pid: string): string => providers.find((p) => p.id === pid)?.name ?? pid

  // The chart's symbol changed (selection, source switch): show it, no search
  useEffect(() => {
    setTyped(false)
    setText(symbol)
    setOpen(false)
  }, [symbol])

  const query = text.trim()
  const {
    results,
    active,
    setActive,
    keys,
    searching,
    error: searchError,
    unanswered
  } = useSymbolSearch({
    query,
    targets: sources.length > 0 ? searchable.filter((p) => sources.includes(p.id)) : searchable,
    filters: single ? values : NO_FILTERS,
    wanted: typed && (query !== '' || hasActiveFilter || single?.listable === true),
    listRef: dropRef
  })

  const choose = (pid: string, sym: string): void => {
    const value = sym.trim().toUpperCase()
    if (!value) return
    setTyped(false)
    setOpen(false)
    setText(value)
    onSelect(pid, value)
  }

  const cancel = (): void => {
    setTyped(false)
    setOpen(false)
    setText(symbol)
  }

  const chooseSource = (id: string): void => {
    const next = toggleSource(
      sources,
      id,
      providers.map((p) => p.id)
    )
    setSources(next)
    // A click on a source starts a listing when it has an active filter, or when the source has few enough
    // symbols to be listed whole (the on-chain indicators, for instance)
    const listable = next.length === 1 && providers.find((p) => p.id === next[0])?.listable === true
    if (
      next.length === 1 &&
      !typed &&
      (listable || Object.values(filterState[next[0]] ?? {}).some((v) => v !== ''))
    ) {
      setTyped(true)
      setText('')
      setOpen(true)
    }
  }

  const setFilter = (filterId: string, value: string): void => {
    if (!single) return
    setFilterState((prev) => ({
      ...prev,
      [single.id]: { ...(prev[single.id] ?? {}), [filterId]: value }
    }))
    // A filter click starts a search with an empty text (some sources can list pairs without text)
    if (!typed) {
      setTyped(true)
      setText('')
    }
  }

  const onKeyDown = (e: React.KeyboardEvent<HTMLInputElement>): void => {
    if (e.key === 'ArrowDown') setOpen(true)
    const taken = keys(e, (hit) => {
      // Without any result the typed text is opened on the chosen source (or the current one)
      if (hit && typed) choose(hit.providerId, hit.symbol)
      else choose(single?.id ?? providerId, query.toUpperCase())
    })
    if (taken) return
    if (e.key === 'Escape') {
      cancel()
    }
  }

  const showDropdown = open && (providers.length > 1 || filters.length > 0 || query !== '')

  // Phone: the list stays under the top bar (never moved over it, so the bar stays in reach) and ends above the
  // keyboard; many results scroll inside it
  useLayoutEffect(() => {
    const el = dropRef.current
    if (!phone || !showDropdown || !el) return
    const fit = (): void => {
      el.style.maxHeight = `${Math.max(120, viewHeight() - el.getBoundingClientRect().top - 8)}px`
    }
    fit()
    window.addEventListener('resize', fit)
    window.visualViewport?.addEventListener('resize', fit)
    return () => {
      window.removeEventListener('resize', fit)
      window.visualViewport?.removeEventListener('resize', fit)
    }
  }, [phone, showDropdown])

  // Phone: drawn at the end of the page, out of the top bar (its sideways slide would move the list with it)
  const portal = (node: React.JSX.Element): React.ReactNode =>
    phone ? createPortal(node, document.body) : node
  const searchWanted = typed && (query !== '' || hasActiveFilter)

  return (
    <div className="search-wrap">
      <input
        ref={inputRef}
        className="symbol-input"
        autoFocus={autoFocus}
        value={text}
        title={withKeys(symbol, keyOf('focusSearch'))} // a long symbol is cut by the narrow box
        placeholder={t('symbolPlaceholder')}
        spellCheck={false}
        onChange={(e) => {
          setTyped(true)
          setText(e.target.value)
          setOpen(true)
        }}
        onKeyDown={onKeyDown}
        onFocus={(e) => {
          e.target.select()
          if (providers.length > 1 || filters.length > 0) setOpen(true) // show the filters right away
        }}
        onBlur={cancel}
      />
      {showDropdown &&
        portal(
          <div
            className="search-dropdown"
            ref={dropRef}
            // a finger sliding in the list moves the list (or its row), never the top bar it belongs to
            onPointerDown={(e) => e.stopPropagation()}
          >
            {providers.length > 1 && (
              <>
                <SourcePills
                  providers={[]}
                  selected={sources}
                  label={t('srcFilterLabel')}
                  keepFocus
                  onToggle={chooseSource}
                />
                <SourcePills
                  providers={otherSources}
                  selected={sources}
                  label={t('srcTradLabel')}
                  keepFocus
                  noAll
                  onToggle={chooseSource}
                />
                {cryptoSources.length > 0 && (
                  <SourcePills
                    providers={cryptoSources}
                    selected={sources}
                    label={t('srcCryptoLabel')}
                    keepFocus
                    noAll
                    onToggle={chooseSource}
                  />
                )}
              </>
            )}
            {filters.map((f) => (
              <div key={f.id} className="search-filter-row">
                <span className="search-filter-label">{f.label}</span>
                {f.options.map((o) => (
                  <button
                    key={o.value}
                    type="button"
                    className={'pill' + ((values[f.id] ?? '') === o.value ? ' on' : '')}
                    onMouseDown={(e) => {
                      e.preventDefault() // keep the focus in the input
                      setFilter(f.id, o.value)
                    }}
                  >
                    {o.label}
                  </button>
                ))}
              </div>
            ))}
            {/* onMouseMove, not onMouseEnter: a list that opens under a still mouse must not choose its row */}
            {results.map((m, i) => (
              <div
                key={m.providerId + '|' + m.symbol}
                className={'search-item' + (i === active ? ' active' : '')}
                onMouseDown={(e) => {
                  e.preventDefault() // keep the focus in the input
                  choose(m.providerId, m.symbol)
                }}
                onMouseMove={() => setActive(() => i)}
              >
                <span className="search-symbol">{highlight(m.symbol, query)}</span>
                <span className="search-name">{m.name ? highlight(m.name, query) : ''}</span>
                <span className="search-exch">{m.exchange ?? ''}</span>
                <span className="search-type">{m.type ?? ''}</span>
                {sources.length !== 1 && <span className="search-src">{nameOf(m.providerId)}</span>}
                <button
                  type="button"
                  className="search-cmp"
                  title={t('cmpAddTip')}
                  onMouseDown={(e) => {
                    e.preventDefault()
                    e.stopPropagation()
                    requestCompare(m.providerId, m.symbol) // the active chart stacks it
                    setOpen(false)
                  }}
                >
                  +
                </button>
              </div>
            ))}
            {results.length === 0 && (
              <div className="search-empty">
                {!searchWanted
                  ? t('searchHint')
                  : searching
                    ? t('searching')
                    : searchError
                      ? `${t('searchUnavailable')}: ${searchError}`
                      : t('noResults')}
                {!searching && searchWanted && <KeyBanner feature="world" />}
              </div>
            )}
            {results.length > 0 && (
              <div className="search-count">
                {results.length === 1
                  ? t('resultsCountOne')
                  : t('resultsCount').replace('{n}', String(results.length))}
                {searching ? ` · ${t('searching')}` : ''}
              </div>
            )}
            <SearchUnanswered sources={unanswered} nameOf={nameOf} />
          </div>
        )}
    </div>
  )
}

export default SymbolSearch
