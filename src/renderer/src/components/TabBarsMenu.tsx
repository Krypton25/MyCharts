import { useState } from 'react'
import { t } from '../i18n'
import { usePopover } from '../lib/usePopover'
import { BAR_NAME_MAX, MAX_BARS, cleanBarName, type TabBars } from '../lib/tabBars'
import { askConfirm } from './ConfirmHost'

function TabsIcon(): React.JSX.Element {
  return (
    <svg
      width="15"
      height="15"
      viewBox="0 0 16 16"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.4"
      strokeLinejoin="round"
    >
      <rect x="1.5" y="4" width="13" height="8.5" rx="1.5" />
      <path d="M1.5 6.5h13" />
    </svg>
  )
}

interface Props {
  tabBars: TabBars
  onSwitch: (index: number) => void
  onAdd: (name: string) => void
  onRename: (index: number, name: string) => void
  onRemove: (index: number) => void
}

// "Tabs" button left of the chart tabs: a 3×3 grid of the tab bars (sets of tabs), the open one marked. Click opens
// a bar, right-click renames it, the last cell adds one.
function TabBarsMenu({ tabBars, onSwitch, onAdd, onRename, onRemove }: Props): React.JSX.Element {
  const pop = usePopover()
  const [editing, setEditing] = useState<number | 'new' | null>(null)
  const current = tabBars.bars[tabBars.current]
  const close = (): void => {
    pop.setOpen(false)
    setEditing(null)
  }

  // Inline name field of a cell (rename, or the name of a new bar)
  const nameInput = (initial: string, commit: (name: string) => void): React.JSX.Element => (
    <input
      className="tbar-input"
      autoFocus
      defaultValue={initial}
      maxLength={BAR_NAME_MAX}
      placeholder={t('tabBarNamePlaceholder')}
      onFocus={(e) => e.currentTarget.select()}
      onBlur={(e) => {
        const name = cleanBarName(e.currentTarget.value)
        if (name) commit(name)
        setEditing(null)
      }}
      onKeyDown={(e) => {
        e.stopPropagation() // Escape closes the field, not the menu
        if (e.key === 'Enter') e.currentTarget.blur()
        if (e.key === 'Escape') {
          e.currentTarget.value = ''
          e.currentTarget.blur()
        }
      }}
    />
  )

  return (
    <div className="tbar-wrap" ref={pop.ref}>
      <button
        className={'tbar-btn' + (pop.open ? ' on' : '')}
        title={t('tabBarsTip').replace('{name}', current?.name ?? '')}
        onClick={() => {
          setEditing(null) // a name left half typed when the menu closed is dropped
          pop.setOpen(!pop.open)
        }}
      >
        <TabsIcon />
        <span>{t('tabBarsLabel')}</span>
      </button>
      {pop.open && (
        <div className="tbar-pop" ref={pop.popRef}>
          <div className="tbar-title">{t('tabBarsTitle')}</div>
          <div className="tbar-grid">
            {tabBars.bars.map((b, i) =>
              editing === i ? (
                <div key={b.id} className="tbar-cell editing">
                  {nameInput(b.name, (name) => onRename(i, name))}
                </div>
              ) : (
                <div
                  key={b.id}
                  className={'tbar-cell' + (i === tabBars.current ? ' active' : '')}
                  title={b.name + '\n' + t('tabBarCellTip')}
                  onClick={() => {
                    onSwitch(i)
                    close()
                  }}
                  onContextMenu={(e) => {
                    e.preventDefault()
                    setEditing(i)
                  }}
                >
                  <span className="tbar-name">{b.name}</span>
                  {i !== tabBars.current && (
                    <button
                      className="tbar-x"
                      title={t('tabBarRemove')}
                      onClick={(e) => {
                        e.stopPropagation()
                        void askConfirm(t('tabBarRemoveAsk').replace('{name}', b.name), {
                          yes: t('tabBarRemove')
                        }).then((yes) => {
                          if (yes) onRemove(i)
                        })
                      }}
                    >
                      ×
                    </button>
                  )}
                </div>
              )
            )}
            {tabBars.bars.length < MAX_BARS &&
              (editing === 'new' ? (
                <div className="tbar-cell editing">{nameInput('', onAdd)}</div>
              ) : (
                <button
                  className="tbar-cell tbar-add"
                  title={t('tabBarAdd')}
                  onClick={() => setEditing('new')}
                >
                  +
                </button>
              ))}
          </div>
          <div className="tbar-note">{t('tabBarsNote').replace('{n}', String(MAX_BARS))}</div>
        </div>
      )}
    </div>
  )
}

export default TabBarsMenu
