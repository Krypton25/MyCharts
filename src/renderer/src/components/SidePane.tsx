import { useOnline } from '../lib/online'
import { Fragment, Suspense, memo, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { PanelShownContext } from '../lib/visibility'
import { t } from '../i18n'
import { clampPaneWidth, DEFAULT_PANE_WIDTH } from '../lib/useSidePane'
import { panelById, type PanelDef, type PanelProps } from '../panels/registry'

interface SidePaneProps {
  panelId: string | null
  width: number
  panelProps: PanelProps
  onWidthChange: (width: number) => void
  onClose: () => void
}

// A panel opened once stays mounted until the profile changes: switching to another panel (or closing the pane)
// only hides it (display: none). Its state (tab, selection, folded blocks, typed text, results, a run going on)
// stays as it was. While hidden it keeps the props it had when it was left (no reload for each symbol picked
// elsewhere) and gets the current ones back when it shows; its refresh timers pause through PanelShownContext
// (lib/visibility.ts). Each kept panel has its own scroll box and its own spot in the title bar.
// React's <Activity> was not used: it runs the effects' cleanups on hide, and the panels' "still mounted" guards
// (aliveRef) would then drop the answer of a scan or an optimization running at that moment.
function SidePane({
  panelId,
  width,
  panelProps,
  onWidthChange,
  onClose
}: SidePaneProps): React.JSX.Element | null {
  const online = useOnline()
  const panel = panelById(panelId)
  // the panels opened since the profile was chosen, in the order they were opened
  const [kept, setKept] = useState<{ profile: string | null; ids: string[] }>({
    profile: panelProps.profileId,
    ids: []
  })
  if (kept.profile !== panelProps.profileId) setKept({ profile: panelProps.profileId, ids: [] })
  else if (panel && !kept.ids.includes(panel.id)) setKept({ ...kept, ids: [...kept.ids, panel.id] })
  // the title bar spot of each kept panel
  const [slots, setSlots] = useState<Record<string, HTMLElement | null>>({})
  const slotRefs = useRef(new Map<string, (el: HTMLElement | null) => void>())
  const slotRef = (id: string): ((el: HTMLElement | null) => void) => {
    const known = slotRefs.current.get(id)
    if (known) return known
    const ref = (el: HTMLElement | null): void =>
      setSlots((s) => (s[id] === el ? s : { ...s, [id]: el }))
    slotRefs.current.set(id, ref)
    return ref
  }

  const keptPanels = kept.ids.map(panelById).filter((p): p is PanelDef => p !== null)
  if (keptPanels.length === 0 && !panel) return null

  // Drag the left edge to resize (the pane is on the right: moving left makes it wider)
  const onResizeDown = (e: React.PointerEvent<HTMLDivElement>): void => {
    e.preventDefault()
    const handle = e.currentTarget
    const startX = e.clientX
    const startWidth = clampPaneWidth(width)
    handle.setPointerCapture(e.pointerId)
    const onMove = (ev: PointerEvent): void =>
      onWidthChange(clampPaneWidth(startWidth + startX - ev.clientX))
    const onUp = (): void => {
      handle.removeEventListener('pointermove', onMove)
      handle.removeEventListener('pointerup', onUp)
      handle.removeEventListener('pointercancel', onUp)
    }
    handle.addEventListener('pointermove', onMove)
    handle.addEventListener('pointerup', onUp)
    handle.addEventListener('pointercancel', onUp)
  }

  return (
    <aside
      className="side-pane"
      style={{ width: clampPaneWidth(width), ...(panel ? {} : { display: 'none' }) }}
    >
      <div
        className="side-pane-resize"
        title={t('sideResize')}
        onPointerDown={onResizeDown}
        onDoubleClick={() => onWidthChange(DEFAULT_PANE_WIDTH)}
      />
      <div className="side-pane-header">
        <span className="side-pane-title">{panel ? t(panel.titleKey) : ''}</span>
        {keptPanels.map((p) => (
          <span
            key={p.id}
            className="side-pane-slot"
            ref={slotRef(p.id)}
            style={p.id === panel?.id ? undefined : { display: 'none' }}
          />
        ))}
        <button className="icon-btn" onClick={onClose} title={t('close')}>
          ×
        </button>
      </div>
      {!online && <div className="offline-note">⚠ {t('offlineNote')}</div>}
      <Fragment key={kept.profile ?? ''}>
        {keptPanels.map((p) => (
          <KeptPanel
            key={p.id}
            panel={p}
            visible={p.id === panel?.id}
            panelProps={panelProps}
            headerSlot={slots[p.id] ?? null}
          />
        ))}
      </Fragment>
    </aside>
  )
}

// The scroll box of a kept panel. The scroll positions of the box and of every scrolled list inside it are noted
// as they change and put back when the panel shows again (a box under display: none can lose them).
function KeptPanel({
  panel,
  visible,
  panelProps,
  headerSlot
}: {
  panel: PanelDef
  visible: boolean
  panelProps: PanelProps
  headerSlot: HTMLElement | null
}): React.JSX.Element {
  const box = useRef<HTMLDivElement>(null)
  const scrolled = useRef(new Map<Element, { top: number; left: number }>())
  // the props of the last time it was on screen
  const [shownProps, setShownProps] = useState(panelProps)
  if (visible && shownProps !== panelProps) setShownProps(panelProps)
  useEffect(() => {
    const el = box.current
    if (!el) return
    const note = (e: Event): void => {
      const target = e.target
      if (target instanceof Element)
        scrolled.current.set(target, { top: target.scrollTop, left: target.scrollLeft })
    }
    el.addEventListener('scroll', note, true) // scroll does not bubble: listened in the capture phase
    return () => el.removeEventListener('scroll', note, true)
  }, [])
  useLayoutEffect(() => {
    if (!visible) return
    for (const [target, at] of scrolled.current) {
      if (!target.isConnected) scrolled.current.delete(target)
      else if (target.scrollTop !== at.top || target.scrollLeft !== at.left) {
        target.scrollTop = at.top
        target.scrollLeft = at.left
      }
    }
  }, [visible])
  return (
    <div
      ref={box}
      className="side-pane-body"
      data-panel={panel.id}
      style={visible ? undefined : { display: 'none' }}
    >
      <PanelShownContext.Provider value={visible}>
        <PanelBody
          panel={panel}
          panelProps={visible ? panelProps : shownProps}
          headerSlot={headerSlot}
        />
      </PanelShownContext.Provider>
    </div>
  )
}

// Memoized: a hidden panel, whose props are frozen, does not render again with the rest of the window
const PanelBody = memo(function PanelBody({
  panel,
  panelProps,
  headerSlot
}: {
  panel: PanelDef
  panelProps: PanelProps
  headerSlot: HTMLElement | null
}): React.JSX.Element {
  const Body = panel.component
  return Body ? (
    <Suspense fallback={<div className="pane-empty">{t('loading')}</div>}>
      <Body {...panelProps} headerSlot={headerSlot} />
    </Suspense>
  ) : (
    <div className="pane-empty">{t('panelComingSoon')}</div>
  )
})

export default SidePane
