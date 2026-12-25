import { t } from '../i18n'
import SettingHeader from './SettingHeader'
import Segmented from './Segmented'
import { blockId } from '../lib/settingsBlocks'
import { useTopBarView } from '../lib/topBarView'

// Settings > Appearance: names of the buttons of the top bar (right-click on the bar opens here)
function TopBarSettings(): React.JSX.Element {
  const [view, setView] = useTopBarView()
  return (
    <div className="setting" id={blockId('topbar')}>
      <SettingHeader title={t('topBarSettings')} info={t('topBarNote')} />
      <Segmented
        value={view}
        options={[
          { value: 'compact', label: t('topBarCompact') },
          { value: 'full', label: t('topBarFull') }
        ]}
        onChange={setView}
      />
    </div>
  )
}

export default TopBarSettings
