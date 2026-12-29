import KeyBanner from './KeyBanner'
import SearchUnanswered from './SearchUnanswered'
import type { RefObject } from 'react'
import { t } from '../i18n'
import type { Hit, Unanswered } from '../lib/useSymbolSearch'
import type { ProviderInfo } from '../../../shared/types'

interface Props {
  results: Hit[]
  active: number
  setActive: (update: (i: number) => number) => void
  searching: boolean
  error: string | null
  unanswered: Unanswered[]
  providers: ProviderInfo[]
  onPick: (hit: Hit) => void
  mark?: (hit: Hit) => string | null // written after the name ("✓ added")
  listRef: RefObject<HTMLDivElement | null>
}

// The results of a symbol search under its field (watchlists, plan, options)
function SymbolResults({
  results,
  active,
  setActive,
  searching,
  error,
  unanswered,
  providers,
  onPick,
  mark,
  listRef
}: Props): React.JSX.Element {
  const nameOf = (id: string): string => providers.find((p) => p.id === id)?.name ?? id
  return (
    <div className="wl-results" ref={listRef}>
      {results.map((r, i) => {
        const note = mark?.(r)
        return (
          <div
            key={`${r.providerId}|${r.symbol}`}
            className={'wl-res' + (i === active ? ' active' : '')}
            onMouseDown={(e) => {
              e.preventDefault() // the field keeps the focus
              onPick(r)
            }}
            onMouseMove={() => setActive(() => i)}
          >
            <div className="wl-res-top">
              <span className="wl-res-sym">{r.symbol}</span>
              <span className="wl-res-name">{r.name ?? ''}</span>
              {note && <span className="wl-res-added">{note}</span>}
            </div>
            <div className="wl-res-meta">
              {[r.exchange, r.type, nameOf(r.providerId)].filter(Boolean).join(' · ')}
            </div>
          </div>
        )
      })}
      {results.length === 0 && (
        <div className="search-empty">
          {searching
            ? t('searching')
            : error
              ? `${t('searchUnavailable')}: ${error}`
              : t('noResults')}
          {!searching && <KeyBanner feature="world" />}
        </div>
      )}
      <SearchUnanswered sources={unanswered} nameOf={nameOf} />
    </div>
  )
}

export default SymbolResults
