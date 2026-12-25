import { t } from '../i18n'
import LogoCredit from './LogoCredit'
import SettingHeader from './SettingHeader'
import { blockId } from '../lib/settingsBlocks'
import { useLogoPrefs } from '../lib/symbolLogos'

// Settings > Appearance: where the symbol logos are shown (the tab title and the status line have their own options)
function LogoSettings(): React.JSX.Element {
  const [prefs, setPrefs] = useLogoPrefs()
  return (
    <div className="setting" id={blockId('logos')}>
      <SettingHeader title={t('logoSettingsTitle')} />
      <label className="al-check">
        <input
          type="checkbox"
          checked={prefs.watchlist}
          onChange={(e) => setPrefs({ ...prefs, watchlist: e.target.checked })}
        />{' '}
        {t('logoInWatchlist')}
      </label>
      <LogoCredit />
    </div>
  )
}

export default LogoSettings
