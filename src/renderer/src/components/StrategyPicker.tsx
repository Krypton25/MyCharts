import { t } from '../i18n'
import type { SavedStrategy } from '../../../shared/strategy'
import { usePopover } from '../lib/usePopover'

interface Props {
  list: SavedStrategy[]
  activeId: string | null // null = the strategy open is not saved
  onPick: (s: SavedStrategy) => void
}

// The saved strategies, each with its kind in grey (built from rules, or a script): a native list has one colour a row
function StrategyPicker({ list, activeId, onPick }: Props): React.JSX.Element {
  const { open, setOpen, ref, popRef } = usePopover()
  const active = list.find((s) => s.id === activeId)
  const label = (s: SavedStrategy): React.JSX.Element => (
    <>
      <span className="strat-pick-name">{s.name}</span>
      <span className="strat-kind">{t(s.rules ? 'stratKindRules' : 'stratKindScript')}</span>
    </>
  )
  // arrows move along the rows, as in a native list
  const move = (e: React.KeyboardEvent<HTMLDivElement>): void => {
    if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return
    e.preventDefault()
    const rows = [...e.currentTarget.querySelectorAll('button')]
    const at = rows.findIndex((b) => b === document.activeElement)
    rows[Math.max(0, Math.min(rows.length - 1, at + (e.key === 'ArrowDown' ? 1 : -1)))]?.focus()
  }
  return (
    <div className="strat-picker" ref={ref}>
      <button
        className="tf-select strat-pick"
        aria-haspopup="listbox"
        aria-expanded={open}
        title={active?.name}
        onClick={() => setOpen(!open)}
      >
        {active ? label(active) : <span className="strat-pick-name">{t('stratUnsaved')}</span>}
        <span aria-hidden>▾</span>
      </button>
      {open && (
        <div className="ct-pop strat-pick-pop" role="listbox" ref={popRef} onKeyDown={move}>
          {list.map((s) => (
            <button
              key={s.id}
              role="option"
              aria-selected={s.id === activeId}
              autoFocus={s.id === (activeId ?? list[0].id)}
              className={'ct-item' + (s.id === activeId ? ' on' : '')}
              onClick={() => {
                setOpen(false)
                if (s.id !== activeId) onPick(s)
              }}
            >
              {label(s)}
            </button>
          ))}
        </div>
      )}
    </div>
  )
}

export default StrategyPicker
