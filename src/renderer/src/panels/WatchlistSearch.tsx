import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { useProviders } from '../lib/useProviders'
import { t } from '../i18n'
import SymbolResults from '../components/SymbolResults'
import SourcePills, { toggleSource } from '../components/SourcePills'
import { useSymbolSearch, type Hit } from '../lib/useSymbolSearch'
import { CRYPTO_SOURCES } from '../lib/calendarMarks'
import { usePhone } from '../lib/usePhone'
import { viewBottom } from '../lib/viewport'

interface WatchlistSearchProps {
  currentProviderId: string // source of the chart (fallback for a typed symbol with no result)
  currentSymbol: string // symbol of the chart (quick-add button)
  isAdded: (providerId: string, symbol: string) => boolean
  onAdd: (providerId: string, symbol: string) => void
  focusSignal?: number // changes when something (the row menu) asks for the cursor to come here
}

function WatchlistSearch({
  currentProviderId,
  currentSymbol,
  isAdded,
  onAdd,
  focusSignal
}: WatchlistSearchProps): React.JSX.Element {
  const inputRef = useRef<HTMLInputElement>(null)
  const dropRef = useRef<HTMLDivElement>(null)
  const phone = usePhone()
  const resultsRef = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (focusSignal !== undefined && focusSignal > 0) inputRef.current?.focus()
  }, [focusSignal])
  const providers = useProviders()
  const [text, setText] = useState('')
  const [sources, setSources] = useState<string[]>([]) // chosen sources, several allowed; empty = all
  const [open, setOpen] = useState(false) // dropdown with the source filters and the results

  const query = text.trim()
  const { results, active, setActive, keys, searching, error, unanswered } = useSymbolSearch({
    query,
    targets: providers.filter(
      (p) => p.available !== false && (sources.length === 0 || sources.includes(p.id))
    ),
    wanted: query !== '',
    listRef: resultsRef
  })

  const reset = (): void => setText('')

  const pick = (r: Hit): void => {
    onAdd(r.providerId, r.symbol)
    reset()
  }

  const onKeyDown = (e: React.KeyboardEvent<HTMLInputElement>): void => {
    const taken = keys(e, (hit) => {
      if (hit) return pick(hit)
      if (!query) return
      onAdd(currentProviderId, query) // no result (offline?): add as typed on the chart's source
      reset()
    })
    if (taken || e.key !== 'Escape') return
    reset()
    setOpen(false)
  }

  const toggle = (id: string): void =>
    setSources((cur) =>
      toggleSource(
        cur,
        id,
        providers.map((p) => p.id)
      )
    )
  // Source buttons on two rows, as in the chart's search: everything else, then the crypto sources
  const cryptoSources = providers.filter((p) => CRYPTO_SOURCES.has(p.id))
  const otherSources = providers.filter((p) => !CRYPTO_SOURCES.has(p.id))
  const showDropdown = open && (providers.length > 1 || query !== '')

  // Phone: the list is fixed under the field and goes down to the bottom icon bar (or the keyboard), over the
  // Security details: inside the scrolled list area it was cut at the top of the details
  useLayoutEffect(() => {
    const el = dropRef.current
    const input = inputRef.current
    if (!phone || !showDropdown || !el || !input) return
    const fit = (): void => {
      const top = input.getBoundingClientRect().bottom + 4
      el.style.top = `${top}px`
      el.style.maxHeight = `${Math.max(120, viewBottom() - top - 6)}px`
    }
    fit()
    window.addEventListener('resize', fit)
    window.visualViewport?.addEventListener('resize', fit)
    return () => {
      window.removeEventListener('resize', fit)
      window.visualViewport?.removeEventListener('resize', fit)
    }
  }, [phone, showDropdown])

  return (
    <div className="wl-search">
      <div className="wl-toolbar">
        <input
          className="wl-input"
          ref={inputRef}
          value={text}
          spellCheck={false}
          placeholder={t('wlSearchPlaceholder')}
          onChange={(e) => {
            setText(e.target.value)
            setOpen(true)
          }}
          onKeyDown={onKeyDown}
          onFocus={() => setOpen(true)}
          onBlur={() => setOpen(false)}
        />
        <button
          className="pill"
          title={t('wlAddCurrent')}
          onClick={() => onAdd(currentProviderId, currentSymbol)}
        >
          + {currentSymbol}
        </button>
      </div>

      {showDropdown && (
        <div className="wl-drop" ref={dropRef}>
          {providers.length > 1 && (
            <>
              <SourcePills
                providers={[]}
                selected={sources}
                label={t('wlSource')}
                keepFocus
                onToggle={toggle}
              />
              <SourcePills
                providers={otherSources}
                selected={sources}
                label={t('srcTradLabel')}
                keepFocus
                noAll
                onToggle={toggle}
              />
              {cryptoSources.length > 0 && (
                <SourcePills
                  providers={cryptoSources}
                  selected={sources}
                  label={t('srcCryptoLabel')}
                  keepFocus
                  noAll
                  onToggle={toggle}
                />
              )}
            </>
          )}

          {query !== '' && (
            <SymbolResults
              results={results}
              active={active}
              setActive={setActive}
              searching={searching}
              error={error}
              unanswered={unanswered}
              providers={providers}
              onPick={pick}
              mark={(r) => (isAdded(r.providerId, r.symbol) ? `✓ ${t('wlAddedMark')}` : null)}
              listRef={resultsRef}
            />
          )}
        </div>
      )}
    </div>
  )
}

export default WatchlistSearch
