import { useEffect, useMemo, useRef, useState } from 'react'
import BackgroundSettings from './BackgroundSettings'
import ShortcutsSection from './ShortcutsSection'
import { t, type TextKey } from '../i18n'
import type { ThemeName } from '../lib/chartTheme'
import type { ProfilesState } from '../../../shared/profiles'
import ProfilesSection from './ProfilesSection'
import StorageSection from './StorageSection'
import SettingHeader from './SettingHeader'
import { applyExtendedHours, setExtendedHoursLocal, useExtendedHours } from '../lib/extendedHours'
import {
  applyPerformanceMode,
  setPerformanceModeLocal,
  usePerformanceMode
} from '../lib/performanceMode'
import { LIVE_SEC, type LivePlace } from '../lib/liveRates'
import { refreshLabel } from '../../../shared/refresh'
import {
  LOCALE_CHOICES,
  SYSTEM,
  applyLocaleSettings,
  systemLocale,
  systemTimeZone,
  timeZoneChoices,
  useLocaleSettings
} from '../lib/localeSettings'
import DataSourcesSection from './DataSourcesSection'
import ProvidersInfoSection from './ProvidersInfoSection'
import IexHistorySection from './IexHistorySection'
import AboutSection from './AboutSection'
import UpdatesSection from './UpdatesSection'
import LogoSettings from './LogoSettings'
import AlertSoundSettings from './AlertSoundSettings'
import ConnectBrowser from './ConnectBrowser'
import WebhookSettings from './WebhookSettings'
import TabTitleSettings from './TabTitleSettings'
import TopBarSettings from './TopBarSettings'
import type { ProviderInfo } from '../../../shared/types'
import { useDraggable } from '../lib/useDraggable'
import { useEscape } from '../lib/useDismiss'
import { DEFAULT_APPEARANCE, applyAppearance } from '../lib/appearance'
import { blockId, sectionOf, type SettingsBlock, type SettingsSection } from '../lib/settingsBlocks'
import AppearanceSection, { type AxisSettings } from './AppearanceSection'
import logo from '../assets/logo.svg'
import { EDITION } from '../../../shared/edition'
import { SOURCE_URL } from '../../../shared/project'

interface SettingsDialogProps {
  theme: ThemeName
  onThemeChange: (theme: ThemeName) => void
  profiles: ProfilesState | null
  profileError: string | null
  onProfileSwitch: (id: string) => void
  onProfileCreate: (name: string, starter: boolean) => Promise<boolean>
  onProfileRename: (id: string, name: string) => Promise<boolean>
  onProfileDelete: (id: string) => void
  onProfileExport: () => Promise<boolean>
  onProfileImport: () => void
  providers: ProviderInfo[]
  onProvidersChange: (providers: ProviderInfo[]) => void
  axis: AxisSettings // what the right-click menu of the price axis also offers
  focus?: SettingsBlock // block to scroll to when the dialog opens
  onClose: () => void
}

type SectionId = SettingsSection
// Appearance first (opened by default); System = how the app runs (region, background, updates, profiles)
const SECTIONS: { id: SectionId; label: TextKey }[] = [
  { id: 'appearance', label: 'setSecAppearance' },
  { id: 'shortcuts', label: 'setSecShortcuts' },
  { id: 'market', label: 'setSecMarket' },
  { id: 'database', label: 'setSecDatabase' },
  { id: 'system', label: 'setSecSystem' },
  { id: 'about', label: 'setSecAbout' }
]

// Settings > System > Performance: the Live of each place, normal and in Performance mode (lib/liveRates.ts)
const PERF_ROWS: [LivePlace, TextKey][] = [
  ['chart', 'setPerfChart'],
  ['cell', 'setPerfCell'],
  ['watchlist', 'setPerfWatchlist'],
  ['hot', 'setPerfHot'],
  ['indicators', 'setPerfIndicators']
]

function SettingsDialog({
  theme,
  onThemeChange,
  profiles,
  profileError,
  onProfileSwitch,
  onProfileCreate,
  onProfileRename,
  onProfileDelete,
  onProfileExport,
  onProfileImport,
  providers,
  onProvidersChange,
  axis,
  focus,
  onClose
}: SettingsDialogProps): React.JSX.Element {
  const modalRef = useRef<HTMLDivElement>(null)
  const drag = useDraggable(modalRef)
  const extendedHours = useExtendedHours()
  const performanceMode = usePerformanceMode()
  const [section, setSection] = useState<SectionId>(focus ? sectionOf(focus) : 'appearance')
  const locale = useLocaleSettings()
  const zones = useMemo(() => timeZoneChoices(), [])
  // The choice is saved in the profile and applied at once (dates are written through the same formatters)
  const changeLocale = (patch: Partial<typeof locale>): void => applyLocaleSettings(patch)

  useEffect(() => {
    void window.api.app.getSettings().then((s) => {
      setExtendedHoursLocal(s.extendedHours)
      setPerformanceModeLocal(s.performanceMode)
    })
  }, [])

  useEffect(() => {
    const block = focus ? document.getElementById(blockId(focus)) : null
    if (!block) return
    // a block taller than the window shows its title, not its middle
    const room = block.closest('.modal-body')?.clientHeight ?? Infinity
    block.scrollIntoView({ block: block.offsetHeight > room - 24 ? 'start' : 'center' })
    block.classList.add('setting-focus')
  }, [focus])

  useEscape(true, onClose)

  return (
    <div
      className="modal-backdrop"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose() // click outside the dialog
      }}
    >
      <div
        className="modal modal-wide"
        role="dialog"
        aria-label={t('settings')}
        ref={modalRef}
        style={drag.style}
      >
        <div className="modal-header drag-handle" {...drag.handleProps}>
          <span>{t('settings')}</span>
          <button className="icon-btn" onClick={onClose} title={t('close')}>
            ×
          </button>
        </div>
        <div className="modal-main">
          <nav className="modal-nav" aria-label={t('settings')}>
            <div className="settings-brand">
              <img src={logo} alt="" />
              <span>{t('appName')}</span>
            </div>
            {SECTIONS.map((sec) => (
              <button
                key={sec.id}
                className={section === sec.id ? 'active' : ''}
                onClick={() => setSection(sec.id)}
              >
                {t(sec.label)}
              </button>
            ))}
          </nav>
          {/* small screen: the side list becomes a drop-down at the top (css: .modal-nav-select) */}
          <select
            className="tf-select modal-nav-select"
            aria-label={t('settings')}
            value={section}
            onChange={(e) => setSection(e.target.value as SectionId)}
          >
            {SECTIONS.map((sec) => (
              <option key={sec.id} value={sec.id}>
                {t(sec.label)}
              </option>
            ))}
          </select>
          <div className="modal-body">
            {section === 'system' && (
              <>
                <div className="setting" id={blockId('region')}>
                  <SettingHeader title={t('setRegion')} />
                  <label className="al-field">
                    <span className="st-label">{t('setLanguage')}</span>
                    <select
                      className="tf-select"
                      value={locale.locale}
                      onChange={(e) => changeLocale({ locale: e.target.value })}
                    >
                      <option value={SYSTEM}>
                        {t('setSystem').replace('{v}', systemLocale())}
                      </option>
                      {LOCALE_CHOICES.map((l) => (
                        <option key={l} value={l}>
                          {l}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="al-field">
                    <span className="st-label">{t('setTimeZone')}</span>
                    <select
                      className="tf-select"
                      value={locale.timeZone}
                      onChange={(e) => changeLocale({ timeZone: e.target.value })}
                    >
                      <option value={SYSTEM}>
                        {t('setSystem').replace('{v}', systemTimeZone())}
                      </option>
                      {zones.map((z) => (
                        <option key={z} value={z}>
                          {z}
                        </option>
                      ))}
                    </select>
                  </label>
                </div>
                {window.api.remote && <ConnectBrowser />}
                <AlertSoundSettings />
                {!window.api.remote && <WebhookSettings />}
                <div className="setting" id={blockId('performance')}>
                  <SettingHeader title={t('setPerformance')} info={t('setPerformanceHint')} />
                  <label className="al-check">
                    <input
                      type="checkbox"
                      checked={performanceMode}
                      onChange={(e) => applyPerformanceMode(e.target.checked)}
                    />{' '}
                    {t('setPerformanceMode')}
                  </label>
                  <table className="perf-table">
                    <thead>
                      <tr>
                        <th>{t('setPerfPlace')}</th>
                        <th className={performanceMode ? '' : 'on'}>{t('setPerfNormal')}</th>
                        <th className={performanceMode ? 'on' : ''}>{t('setPerfOn')}</th>
                      </tr>
                    </thead>
                    <tbody>
                      {PERF_ROWS.map(([place, label]) => (
                        <tr key={place}>
                          <td>{t(label)}</td>
                          <td className={performanceMode ? '' : 'on'}>
                            {refreshLabel(LIVE_SEC[place][0])}
                          </td>
                          <td className={performanceMode ? 'on' : ''}>
                            {refreshLabel(LIVE_SEC[place][1])}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                {!window.api.remote && (
                  <>
                    <div className="setting">
                      <SettingHeader title={t('setBackground')} />
                      <BackgroundSettings />
                      <div className="wl-hint small">{t('trayModeNote')}</div>
                    </div>
                    {EDITION.updates ? (
                      <UpdatesSection />
                    ) : (
                      <div className="setting">
                        <SettingHeader title={t('setUpdates')} />
                        <a href={`${SOURCE_URL}/releases`} target="_blank" rel="noreferrer">
                          {t('setUpdatesBtn')}
                        </a>
                      </div>
                    )}
                    <ProfilesSection
                      state={profiles}
                      error={profileError}
                      onSwitch={onProfileSwitch}
                      onCreate={onProfileCreate}
                      onRename={onProfileRename}
                      onDelete={onProfileDelete}
                      onExport={onProfileExport}
                      onImport={onProfileImport}
                    />
                  </>
                )}
              </>
            )}
            {section === 'appearance' && (
              <>
                <AppearanceSection axis={axis} theme={theme} onThemeChange={onThemeChange} />
                <TopBarSettings />
                <TabTitleSettings />
                <LogoSettings />
                <div className="setting">
                  <button
                    className="pill"
                    title={t('apResetTip')}
                    onClick={() => applyAppearance(DEFAULT_APPEARANCE)}
                  >
                    {t('apReset')}
                  </button>
                </div>
              </>
            )}
            {section === 'shortcuts' && <ShortcutsSection />}
            {section === 'market' && (
              <>
                <div className="setting" id={blockId('sessions')}>
                  <SettingHeader title={t('setSessions')} info={t('setExtendedHint')} />
                  <label className="al-check">
                    <input
                      type="checkbox"
                      checked={extendedHours}
                      disabled={window.api.remote}
                      onChange={(e) => applyExtendedHours(e.target.checked)}
                    />{' '}
                    {t('setExtended')}
                  </label>
                </div>
                <DataSourcesSection providers={providers} onProvidersChange={onProvidersChange} />
                {!window.api.remote && providers.some((p) => p.id === 'iex') && (
                  <IexHistorySection />
                )}
                <ProvidersInfoSection />
              </>
            )}
            {section === 'database' && <StorageSection />}
            {section === 'about' && <AboutSection />}
          </div>
        </div>
      </div>
    </div>
  )
}

export default SettingsDialog
