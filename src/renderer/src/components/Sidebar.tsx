import { Fragment } from 'react'
import { panelHint } from '../lib/shortcutHints'
import { t } from '../i18n'
import { SIDEBAR_PANELS, type PanelGroup } from '../panels/registry'
import ScrollStrip from './ScrollStrip'

interface SidebarProps {
  activeId: string | null
  onSelect: (id: string | null) => void // null = close the pane
}

function Sidebar({ activeId, onSelect }: SidebarProps): React.JSX.Element {
  const buttons = (group: PanelGroup): React.JSX.Element[] =>
    SIDEBAR_PANELS.filter((p) => p.group === group).map((p) => (
      <Fragment key={p.id}>
        <button
          className={'sidebar-btn' + (p.id === activeId ? ' active' : '')}
          title={panelHint(t(p.titleKey), p.id)}
          aria-label={t(p.titleKey)}
          onClick={() => onSelect(p.id === activeId ? null : p.id)} // second click closes the pane
        >
          <p.icon />
        </button>
        {p.sepAfter === true && <div className="sidebar-sep" />}
      </Fragment>
    ))

  return (
    <nav className="sidebar" data-settings="size">
      <ScrollStrip
        axis="y"
        bleed="left"
        trackClassName="spread"
        backTitle={t('scrollUp')}
        forwardTitle={t('scrollDown')}
      >
        <div className="sidebar-group">{buttons('top')}</div>
        <div className="sidebar-group">{buttons('bottom')}</div>
      </ScrollStrip>
    </nav>
  )
}

export default Sidebar
