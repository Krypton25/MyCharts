import { useCallback, useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { typing } from '../lib/actions'
import { onSettingsMenu, settingsOf, type SettingsMenuRequest } from '../lib/settingsBlocks'
import { useDismiss } from '../lib/useDismiss'
import { useKeepInView } from '../lib/useKeepInView'
import SettingsItem from './SettingsItem'

// Right-click on any part marked data-settings (lib/settingsBlocks.ts): a menu that opens its settings. A part with a
// right-click menu of its own has already taken the event (preventDefault).
function SettingsMenuHost(): React.JSX.Element | null {
  const [menu, setMenu] = useState<SettingsMenuRequest | null>(null)
  const ref = useRef<HTMLDivElement>(null)
  const close = useCallback(() => setMenu(null), [])
  useKeepInView(ref, menu !== null)
  useDismiss(ref, menu !== null, close)

  useEffect(() => {
    const onContext = (e: MouseEvent): void => {
      if (e.defaultPrevented || typing(e)) return
      const blocks = settingsOf(e.target)
      if (blocks.length === 0) return
      e.preventDefault()
      setMenu({ x: e.clientX, y: e.clientY, blocks })
    }
    const off = onSettingsMenu(setMenu)
    window.addEventListener('contextmenu', onContext)
    return () => {
      off()
      window.removeEventListener('contextmenu', onContext)
    }
  }, [])

  if (!menu) return null
  return createPortal(
    <div
      ref={ref}
      className="wl-menu settings-menu"
      style={{ left: menu.x, top: menu.y }}
      onContextMenu={(e) => e.preventDefault()}
    >
      {menu.blocks.map((b) => (
        <SettingsItem key={b} block={b} close={close} />
      ))}
    </div>,
    document.body
  )
}

export default SettingsMenuHost
