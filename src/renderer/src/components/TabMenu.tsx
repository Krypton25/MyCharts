import { useRef } from 'react'
import { createPortal } from 'react-dom'
import { t } from '../i18n'
import { openSettings } from '../lib/settingsBlocks'
import { useDismiss } from '../lib/useDismiss'
import { useKeepInView } from '../lib/useKeepInView'

// Right-click menu of a chart tab
function TabMenu({
  x,
  y,
  title,
  onDuplicate,
  onCloseTab,
  onClose
}: {
  x: number
  y: number
  title: string
  onDuplicate?: () => void // absent when the tabs are full
  onCloseTab?: () => void // absent on the last tab, which cannot be closed
  onClose: () => void
}): React.JSX.Element {
  const ref = useRef<HTMLDivElement>(null)
  useKeepInView(ref)
  useDismiss(ref, true, onClose)
  const item = (label: string, run: () => void): React.JSX.Element => (
    <button
      className="wl-menu-item"
      onClick={() => {
        onClose()
        run()
      }}
    >
      {label}
    </button>
  )
  return createPortal(
    <div className="wl-menu wtab-menu" style={{ left: x, top: y }} ref={ref}>
      <div className="wl-menu-title">{title}</div>
      {onDuplicate && item(t('tabDuplicate'), onDuplicate)}
      {onCloseTab && item(t('tabClose'), onCloseTab)}
      {item(t('tabSettings'), () => openSettings('tabs'))}
    </div>,
    document.body
  )
}

export default TabMenu
