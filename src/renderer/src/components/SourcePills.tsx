import { useCallback, useEffect, useRef, useState } from 'react'
import { t } from '../i18n'
import type { ProviderInfo } from '../../../shared/types'

interface SourcePillsProps {
  providers: ProviderInfo[]
  selected: string[] // chosen sources (several allowed); empty = all of them
  onToggle: (id: string) => void // a source id, or '' for "All"
  label: string
  keepFocus?: boolean // keeps the focus in the text field next to it
  noAll?: boolean // no "All" button (second row of a split list)
}

// Row of source buttons (no providers: the All button alone, without arrows): several can be on at once; the row scrolls with the arrows (or the wheel) when it is too long.
function SourcePills({
  providers,
  selected,
  onToggle,
  label,
  keepFocus,
  noAll
}: SourcePillsProps): React.JSX.Element {
  const rowRef = useRef<HTMLDivElement>(null)
  const [canLeft, setCanLeft] = useState(false)
  const [canRight, setCanRight] = useState(false)

  const measure = useCallback((): void => {
    const el = rowRef.current
    if (!el) return
    setCanLeft(el.scrollLeft > 1)
    setCanRight(el.scrollLeft + el.clientWidth < el.scrollWidth - 1)
  }, [])

  useEffect(() => {
    measure()
    const el = rowRef.current
    if (!el) return
    const ro = new ResizeObserver(measure)
    ro.observe(el)
    return () => ro.disconnect()
  }, [measure, providers.length])

  const scroll = (dir: -1 | 1): void =>
    rowRef.current?.scrollBy({ left: dir * 120, behavior: 'smooth' })
  const down = (e: React.MouseEvent): void => {
    if (keepFocus) e.preventDefault()
  }

  const items = [
    ...(noAll ? [] : [{ id: '', name: t('srcAll'), available: true as boolean | undefined }]),
    ...providers
  ]
  return (
    <div className="src-pills">
      <span className="search-filter-label">{label}</span>
      {providers.length > 0 && (
        <button
          type="button"
          className="src-arrow"
          disabled={!canLeft}
          onMouseDown={down}
          onClick={() => scroll(-1)}
          title="◀"
        >
          ◀
        </button>
      )}
      <div
        className="src-row"
        ref={rowRef}
        onScroll={measure}
        onWheel={(e) => {
          if (rowRef.current && e.deltaY !== 0) rowRef.current.scrollLeft += e.deltaY
        }}
      >
        {items.map((p) => {
          const on = p.id === '' ? selected.length === 0 : selected.includes(p.id)
          return (
            <button
              key={p.id || 'all'}
              type="button"
              className={'pill' + (on ? ' on' : '') + (p.available === false ? ' off' : '')}
              title={p.available === false ? t('srcNeedsKey') : undefined}
              onMouseDown={down}
              onClick={() => p.available !== false && onToggle(p.id)}
            >
              {p.name}
            </button>
          )
        })}
      </div>
      {providers.length > 0 && (
        <button
          type="button"
          className="src-arrow"
          disabled={!canRight}
          onMouseDown={down}
          onClick={() => scroll(1)}
          title="▶"
        >
          ▶
        </button>
      )}
    </div>
  )
}

// New list of chosen sources after a click on one of them ('' = All)
export function toggleSource(selected: string[], id: string, all: string[]): string[] {
  if (id === '') return []
  const next = selected.includes(id) ? selected.filter((x) => x !== id) : [...selected, id]
  return next.length === all.length ? [] : next // every source chosen = All
}

export default SourcePills
