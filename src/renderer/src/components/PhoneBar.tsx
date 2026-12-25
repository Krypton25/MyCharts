import { t } from '../i18n'
import { SIDEBAR_PANELS } from '../panels/registry'

interface PhoneBarProps {
  activeId: string | null
  onSelect: (id: string | null) => void // null = close the sheet
  overviewOpen: boolean
  overviewIcon: React.ReactNode
  onOverview: () => void // opens / closes the market overview (a full-screen sheet too)
}

// Phone layout of the web client: the sidebar becomes a bar at the bottom of the screen (scrolls sideways with the
// finger); a panel opens as a full-screen sheet above it, a second tap on its button closes it. The market overview
// (a button of the top bar on a computer) comes first.
function PhoneBar({
  activeId,
  onSelect,
  overviewOpen,
  overviewIcon,
  onOverview
}: PhoneBarProps): React.JSX.Element {
  return (
    <nav className="phone-bar" aria-label={t('phonePanels')}>
      <button
        className={'phone-bar-btn' + (overviewOpen ? ' active' : '')}
        aria-label={t('moTitle')}
        aria-pressed={overviewOpen}
        onClick={onOverview}
      >
        {overviewIcon}
        <span className="phone-bar-label">{t('moTitle')}</span>
      </button>
      {SIDEBAR_PANELS.map((p) => (
        <button
          key={p.id}
          className={'phone-bar-btn' + (p.id === activeId ? ' active' : '')}
          aria-label={t(p.titleKey)}
          aria-pressed={p.id === activeId}
          onClick={() => onSelect(p.id === activeId ? null : p.id)}
        >
          <p.icon />
          <span className="phone-bar-label">{t(p.titleKey)}</span>
        </button>
      ))}
    </nav>
  )
}

export default PhoneBar
