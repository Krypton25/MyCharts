import { useRef } from 'react'
import { useDismiss } from '../lib/useDismiss'
import { t } from '../i18n'
import { copyText } from '../lib/clipboard'
import { useKeepInView } from '../lib/useKeepInView'
import { itemsOf } from '../lib/watchlistState'
import { addToWatchlist, useWatchlists } from '../lib/watchlistStore'
import { requestCompare } from '../lib/useCompare'

export interface SymbolMenuTarget {
  x: number
  y: number
  providerId: string
  symbol: string
}

interface SymbolMenuProps {
  target: SymbolMenuTarget
  onClose: () => void
  openInTab: (providerId: string, symbol: string) => void
  openSymbol?: (providerId: string, symbol: string) => void // "Open chart" (the active chart)
}

// Right-click menu of a ticker shown outside the watchlists: open on the chart or in a new tab, compare on the
// active chart, copy the ticker, add to a personal watchlist
function SymbolMenu({
  target,
  onClose,
  openInTab,
  openSymbol
}: SymbolMenuProps): React.JSX.Element {
  const ref = useRef<HTMLDivElement>(null)
  const [personal] = useWatchlists()
  useKeepInView(ref)
  useDismiss(ref, true, onClose)

  const run = (f: () => void) => (): void => {
    f()
    onClose()
  }
  const has = (listId: string): boolean => {
    const list = personal.lists.find((l) => l.id === listId)
    return list
      ? itemsOf(list).some((i) => i.providerId === target.providerId && i.symbol === target.symbol)
      : false
  }

  return (
    <div
      className="wl-menu wl-menu-mark"
      style={{ position: 'fixed', left: target.x, top: target.y }}
      ref={ref}
    >
      <div className="wl-menu-title">{target.symbol}</div>
      {openSymbol && (
        <button
          className="wl-menu-item"
          onClick={run(() => openSymbol(target.providerId, target.symbol))}
        >
          {t('symOpenChart')}
        </button>
      )}
      <button
        className="wl-menu-item"
        onClick={run(() => openInTab(target.providerId, target.symbol))}
      >
        {t('wlOpenInTab')}
      </button>
      <button
        className="wl-menu-item"
        onClick={run(() => requestCompare(target.providerId, target.symbol))}
      >
        {t('cmpAdd')}
      </button>
      <button className="wl-menu-item" onClick={run(() => void copyText(target.symbol))}>
        {t('symCopy')}
      </button>
      <div className="wl-menu-label">{t('wlAddToList')}</div>
      {personal.lists
        .filter((l) => !l.mark)
        .map((l) => (
          <button
            key={l.id}
            className="wl-menu-item wl-menu-sub"
            disabled={has(l.id)}
            onClick={run(
              () =>
                void addToWatchlist(l.id, { providerId: target.providerId, symbol: target.symbol })
            )}
          >
            {has(l.id) ? '✓ ' : ''}
            {l.name}
          </button>
        ))}
    </div>
  )
}

export default SymbolMenu
