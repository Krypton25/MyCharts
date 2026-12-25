import { byName } from '../../../shared/searchRank'
import { useEffect, useMemo, useRef, useState } from 'react'
import { t } from '../i18n'
import { keysFor } from '../lib/platform'

// Ctrl+K: every action of the app, found by typing part of its name. The list is built by App (it owns the state
// the actions change); this component only filters, shows and runs.

export interface Command {
  id: string
  title: string
  group: string // shown on the right, also searched
  keys?: string // the shortcut, when there is one
  run: () => void
}

const MAX_SHOWN = 60

// Every word typed must appear somewhere in the title or the group, in any order
function matches(c: Command, words: string[]): boolean {
  const hay = `${c.title} ${c.group} ${c.keys ?? ''}`.toLowerCase()
  return words.every((w) => hay.includes(w))
}

function CommandPalette({
  commands,
  onClose
}: {
  commands: Command[]
  onClose: () => void
}): React.JSX.Element {
  const [query, setQuery] = useState('')
  const [index, setIndex] = useState(0)
  const listRef = useRef<HTMLDivElement>(null)
  const shown = useMemo(() => {
    const words = query.toLowerCase().split(/\s+/).filter(Boolean)
    const found = words.length === 0 ? commands : commands.filter((c) => matches(c, words))
    return byName(found, words.join(' '), (c) => c.title).slice(0, MAX_SHOWN)
  }, [commands, query])

  useEffect(() => setIndex(0), [query])
  useEffect(() => {
    listRef.current?.querySelector('.cp-item.on')?.scrollIntoView({ block: 'nearest' })
  }, [index])

  const run = (c: Command | undefined): void => {
    if (!c) return
    onClose()
    window.setTimeout(c.run, 0) // after the palette is gone, so the action finds the focus where it was
  }

  return (
    <div
      className="modal-backdrop cp-backdrop"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose()
      }}
    >
      <div className="cp" role="dialog" aria-label={t('cpTitle')}>
        <input
          className="cp-input"
          autoFocus
          placeholder={t('cpPlaceholder')}
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'ArrowDown') {
              e.preventDefault()
              setIndex((i) => Math.min(shown.length - 1, i + 1))
            } else if (e.key === 'ArrowUp') {
              e.preventDefault()
              setIndex((i) => Math.max(0, i - 1))
            } else if (e.key === 'Enter') {
              e.preventDefault()
              run(shown[index])
            } else if (e.key === 'Escape') {
              e.preventDefault()
              e.stopPropagation()
              onClose()
            }
          }}
        />
        <div className="cp-list" ref={listRef}>
          {shown.length === 0 && <div className="cp-empty">{t('noResults')}</div>}
          {shown.map((c, i) => (
            <button
              key={c.id}
              className={'cp-item' + (i === index ? ' on' : '')}
              onMouseMove={() => setIndex(i)}
              onClick={() => run(c)}
            >
              <span className="cp-title">{c.title}</span>
              {c.keys && <kbd>{keysFor(c.keys)}</kbd>}
              <span className="cp-group">{c.group}</span>
            </button>
          ))}
        </div>
      </div>
    </div>
  )
}

export default CommandPalette
