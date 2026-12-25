import { t } from '../i18n'
import { labelOf, openSettings, type SettingsBlock } from '../lib/settingsBlocks'

// Line of a right-click menu that opens the Settings at a block, framed
function SettingsItem({
  block,
  look = 'list',
  close
}: {
  block: SettingsBlock
  look?: 'list' | 'chart' // the menus of the lists and tabs, or those of the charts (a column of ticks)
  close: () => void
}): React.JSX.Element {
  return (
    <button
      type="button"
      className={look === 'chart' ? 'axis-menu-item' : 'wl-menu-item'}
      onClick={() => {
        close()
        openSettings(block)
      }}
    >
      {look === 'chart' && <span className="axis-menu-check">⚙&#xFE0E;</span>}
      {t('settingsOf').replace('{name}', t(labelOf(block)))}
    </button>
  )
}

export default SettingsItem
