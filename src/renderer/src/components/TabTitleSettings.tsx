import { t, type TextKey } from '../i18n'
import SettingHeader from './SettingHeader'
import { blockId } from '../lib/settingsBlocks'
import { useTabTitle, type TabTitle } from '../lib/tabTitle'
import { useTopBarView } from '../lib/topBarView'

const ITEMS: { key: keyof TabTitle; label: TextKey }[] = [
  { key: 'logo', label: 'tabTitleLogo' },
  { key: 'ticker', label: 'tabTitleTicker' },
  { key: 'price', label: 'tabTitlePrice' },
  { key: 'change', label: 'tabTitleChange' }
]

// Settings > Appearance: what the chart tabs show (right-click on a tab > Settings opens here)
function TabTitleSettings(): React.JSX.Element {
  const [title, setTitle] = useTabTitle()
  const [view] = useTopBarView()
  return (
    <div className="setting" id={blockId('tabs')}>
      <SettingHeader title={t('tabTitleSettings')} />
      {ITEMS.map(({ key, label }) => (
        <label className="al-check" key={key}>
          <input
            type="checkbox"
            checked={title[key]}
            disabled={view === 'compact' && (key === 'price' || key === 'change')}
            onChange={(e) => setTitle({ ...title, [key]: e.target.checked })}
          />{' '}
          {t(label)}
        </label>
      ))}
      <div className="wl-hint small">{t('tabTitleNote')}</div>
    </div>
  )
}

export default TabTitleSettings
