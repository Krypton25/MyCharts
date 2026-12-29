import { useEffect, useRef, useState } from 'react'
import { useLongPressReorder } from '../lib/useLongPressReorder'
import { useOverflowArrows } from '../lib/useOverflowArrows'
import { symbolLabel } from '../lib/symbolLabel'
import { useShownTabTitle, useTabQuotes } from '../lib/tabTitle'
import { keyOf } from '../lib/watchlistState'
import TabLabel from './TabLabel'
import TabMenu from './TabMenu'
import {
  MAX_TABS,
  addTab,
  cellCount,
  closeTab,
  moveTab,
  type CellConfig,
  type Workspace
} from '../lib/layoutState'
import { t } from '../i18n'

const TAP_MS = 300 // a longer press picks the tab up (useLongPressReorder)
const TAP_PX = 10
const DOUBLE_TAP_MS = 350

interface TabStripProps {
  workspace: Workspace
  setWorkspace: React.Dispatch<React.SetStateAction<Workspace>>
  activeCell: CellConfig
  onDuplicate: (index: number) => void
}

// The chart tabs of the title bar: click to open, drag to reorder, right-click for the menu. When they do not fit,
// the wheel scrolls them and arrows appear at the ends that can still be reached.
function TabStrip({
  workspace,
  setWorkspace,
  activeCell,
  onDuplicate
}: TabStripProps): React.JSX.Element {
  // Chart tabs reordered by drag and drop (same gesture as the watchlist rows)
  const tabDragRef = useRef<number | null>(null)
  const [tabDrop, setTabDrop] = useState<{ index: number; after: boolean } | null>(null)
  // Touch (web app on a phone): a long press on a tab picks it up, lifting the finger over another tab puts it there;
  // lifted where it was, the tab opens its menu
  const listRef = useRef<HTMLDivElement>(null)
  const [menu, setMenu] = useState<{ x: number; y: number; id: string } | null>(null) // right-click or long press
  const tabTouch = useLongPressReorder(
    listRef,
    (fromId, toId) =>
      setWorkspace((w) => {
        const from = w.tabs.findIndex((x) => x.id === fromId)
        const to = w.tabs.findIndex((x) => x.id === toId)
        return from < 0 || to < 0 ? w : moveTab(w, from, to > from ? to + 1 : to)
      }),
    true,
    false,
    (id, x, y) => setMenu({ x, y, id })
  )
  // Touch: a double tap on a tab duplicates it. The mouse events a tap makes up are dropped after the second one: they
  // would open the first tab again.
  const press = useRef<{ x: number; y: number; at: number } | null>(null)
  const lastTap = useRef<{ id: string; at: number } | null>(null)
  const onTabTouchEnd = (e: React.TouchEvent, id: string, index: number): void => {
    const from = press.current
    const p = e.changedTouches[0]
    press.current = null
    const tap =
      from !== null &&
      e.timeStamp - from.at < TAP_MS &&
      Math.hypot(p.clientX - from.x, p.clientY - from.y) < TAP_PX &&
      !(e.target as Element).closest('.wtab-x')
    const last = lastTap.current
    lastTap.current = tap ? { id, at: e.timeStamp } : null
    if (!tap || last?.id !== id || e.timeStamp - last.at > DOUBLE_TAP_MS) return
    lastTap.current = null
    e.preventDefault()
    onDuplicate(index)
  }
  const arrows = useOverflowArrows(listRef)
  const menuTab = menu ? workspace.tabs.findIndex((x) => x.id === menu.id) : -1

  // What the tabs show (Settings > Appearance > Tab title)
  const title = useShownTabTitle()
  const heads = workspace.tabs.map((tb) => tb.layout.cells[tb.layout.active])
  const quotes = useTabQuotes(heads, workspace.active, title.price || title.change)
  const nameOf = (i: number): string => symbolLabel(heads[i].providerId, heads[i].symbol)

  // The open tab is always brought into view (opened from a panel, Ctrl+Tab, a tab bar switched), and stays there when
  // the tabs grow (their quotes arrive) or the bar shrinks (arrows, an icon on its right), unless the user scrolled
  const activeId = workspace.tabs[workspace.active]?.id
  const scrolledRef = useRef(false)
  const tabCount = workspace.tabs.length
  useEffect(() => {
    scrolledRef.current = false
  }, [activeId])
  useEffect(() => {
    const list = listRef.current
    if (!list) return
    const reveal = (): void => {
      if (!scrolledRef.current)
        list
          .querySelector<HTMLElement>('.wtab.active')
          ?.scrollIntoView({ block: 'nearest', inline: 'nearest' })
    }
    reveal()
    const ro = new ResizeObserver(reveal)
    ro.observe(list)
    for (const tab of list.children) ro.observe(tab)
    return () => ro.disconnect()
  }, [activeId, tabCount])

  const arrow = (dir: -1 | 1): React.JSX.Element => (
    <button
      type="button"
      className={'wtab-arrow' + (dir < 0 ? ' back' : ' forward')}
      title={dir < 0 ? t('tabsScrollLeft') : t('tabsScrollRight')}
      aria-label={dir < 0 ? t('tabsScrollLeft') : t('tabsScrollRight')}
      tabIndex={-1}
      onMouseDown={(e) => {
        if (e.button !== 0) return
        scrolledRef.current = true
        arrows.hold(dir)
      }}
      onMouseLeave={arrows.stop}
    >
      {dir < 0 ? '‹' : '›'}
    </button>
  )

  return (
    <>
      {arrows.canBack && arrow(-1)}
      <div
        className="wtab-list"
        ref={listRef}
        onWheel={(e) => {
          scrolledRef.current = true
          e.currentTarget.scrollLeft += e.deltaY // the wheel scrolls the tabs sideways
        }}
        onTouchMove={() => {
          scrolledRef.current = true
        }}
      >
        {workspace.tabs.map((tb, i) => {
          const cells = cellCount(tb.layout)
          const head = heads[i]
          return (
            <div
              key={tb.id}
              className={
                'wtab' +
                (i === workspace.active ? ' active' : '') +
                (tabDrop?.index === i ? (tabDrop.after ? ' drop-after' : ' drop-before') : '') +
                (tabTouch.dragged === tb.id ? ' lifted' : '') +
                (tabTouch.over === tb.id && tabTouch.dragged !== tb.id
                  ? i > workspace.tabs.findIndex((x) => x.id === tabTouch.dragged)
                    ? ' drop-after'
                    : ' drop-before'
                  : '')
              }
              data-reorder-key={tb.id}
              draggable
              onDragStart={(e) => {
                tabDragRef.current = i
                e.dataTransfer.effectAllowed = 'move'
                e.dataTransfer.setData('text/plain', tb.id)
              }}
              onDragOver={(e) => {
                if (tabDragRef.current === null) return
                e.preventDefault()
                const r = e.currentTarget.getBoundingClientRect()
                const after = e.clientX > r.left + r.width / 2
                setTabDrop((d) =>
                  d && d.index === i && d.after === after ? d : { index: i, after }
                )
              }}
              onDrop={(e) => {
                e.preventDefault()
                const from = tabDragRef.current
                const r = e.currentTarget.getBoundingClientRect()
                if (from !== null)
                  setWorkspace((w) =>
                    moveTab(w, from, e.clientX > r.left + r.width / 2 ? i + 1 : i)
                  )
                tabDragRef.current = null
                setTabDrop(null)
              }}
              onDragEnd={() => {
                tabDragRef.current = null
                setTabDrop(null)
              }}
              onMouseDown={(e) => {
                if (e.button === 0) setWorkspace((w) => ({ ...w, active: i }))
              }}
              onTouchStart={(e) => {
                const p = e.touches[0]
                press.current =
                  e.touches.length === 1 ? { x: p.clientX, y: p.clientY, at: e.timeStamp } : null
              }}
              onTouchEnd={(e) => onTabTouchEnd(e, tb.id, i)}
              onContextMenu={(e) => {
                e.preventDefault()
                setMenu({ x: e.clientX, y: e.clientY, id: tb.id })
              }}
              title={`${nameOf(i)}\n${t('tabMenuTip')}`}
            >
              <TabLabel
                name={nameOf(i)}
                providerId={head.providerId}
                symbol={head.symbol}
                show={title}
                quote={quotes[keyOf(head.providerId, head.symbol)]}
              />
              {cells > 1 && (
                <span className="wtab-sub">{`${tb.layout.cols}×${tb.layout.rows}`}</span>
              )}
              {workspace.tabs.length > 1 && (
                <button
                  className="wtab-x"
                  title={t('tabClose')}
                  onMouseDown={(e) => {
                    if (e.button !== 0) return
                    e.stopPropagation()
                    setWorkspace((w) => closeTab(w, i))
                  }}
                >
                  ×
                </button>
              )}
            </div>
          )
        })}
      </div>
      {arrows.canForward && arrow(1)}
      <button
        className="wtab-add"
        title={t('tabNew')}
        disabled={workspace.tabs.length >= MAX_TABS}
        onClick={() => setWorkspace((w) => addTab(w, activeCell))}
        onContextMenu={(e) => {
          e.preventDefault()
          onDuplicate(workspace.active)
        }}
      >
        +
      </button>
      {menu && menuTab >= 0 && (
        <TabMenu
          x={menu.x}
          y={menu.y}
          title={nameOf(menuTab)}
          onDuplicate={workspace.tabs.length < MAX_TABS ? () => onDuplicate(menuTab) : undefined}
          onCloseTab={
            workspace.tabs.length > 1 ? () => setWorkspace((w) => closeTab(w, menuTab)) : undefined
          }
          onClose={() => setMenu(null)}
        />
      )}
    </>
  )
}

export default TabStrip
