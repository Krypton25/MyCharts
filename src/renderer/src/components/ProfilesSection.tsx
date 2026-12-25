import { askConfirm } from './ConfirmHost'
import { useState } from 'react'
import { t } from '../i18n'
import SettingHeader from './SettingHeader'
import { blockId } from '../lib/settingsBlocks'
import type { ProfilesState } from '../../../shared/profiles'

interface ProfilesSectionProps {
  state: ProfilesState | null
  error: string | null
  onSwitch: (id: string) => void
  onCreate: (name: string, starter: boolean) => Promise<boolean>
  onRename: (id: string, name: string) => Promise<boolean>
  onDelete: (id: string) => void
  onExport: () => Promise<boolean> // false: the dialog was closed, or it failed
  onImport: () => void
}

function ProfilesSection({
  state,
  error,
  onSwitch,
  onCreate,
  onRename,
  onDelete,
  onExport,
  onImport
}: ProfilesSectionProps): React.JSX.Element {
  const [name, setName] = useState('')
  const [exported, setExported] = useState(false)
  const [starter, setStarter] = useState(true) // a new profile gets the example view (shared/starterView.ts)

  if (!state) {
    return (
      <div className="setting">
        <SettingHeader title={t('settingsProfile')} />
        <div className="profile-error">{error ?? t('profilesUnavailable')}</div>
      </div>
    )
  }

  const active = state.profiles.find((p) => p.id === state.activeId)
  const clean = name.trim()

  const add = async (): Promise<void> => {
    if (clean && (await onCreate(clean, starter))) setName('')
  }
  const rename = async (): Promise<void> => {
    if (clean && active && (await onRename(active.id, clean))) setName('')
  }
  const remove = (): void => {
    if (!active) return
    const id = active.id
    void askConfirm(t('profileDeleteConfirm').replace('{name}', active.name)).then((ok) => {
      if (ok) onDelete(id)
    })
  }

  return (
    <div className="setting" id={blockId('profiles')}>
      <SettingHeader title={t('settingsProfile')} />
      <div className="wl-hint small">{t('profileNote')}</div>
      <div className="profile-row">
        <select
          className="tf-select"
          value={state.activeId}
          onChange={(e) => onSwitch(e.target.value)}
        >
          {state.profiles.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name}
            </option>
          ))}
        </select>
        <div className="segmented">
          <button className="seg-btn" onClick={remove} disabled={state.profiles.length <= 1}>
            {t('profileDelete')}
          </button>
        </div>
      </div>
      <div className="profile-row">
        <input
          className="profile-input"
          value={name}
          maxLength={40}
          placeholder={t('profileNamePlaceholder')}
          onChange={(e) => setName(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') void add()
          }}
        />
        <div className="segmented">
          <button className="seg-btn" onClick={() => void add()} disabled={!clean}>
            {t('profileAdd')}
          </button>
          <button className="seg-btn" onClick={() => void rename()} disabled={!clean}>
            {t('profileRename')}
          </button>
        </div>
      </div>
      <label className="al-check" title={t('profileStarterTip')}>
        <input type="checkbox" checked={starter} onChange={(e) => setStarter(e.target.checked)} />{' '}
        {t('profileStarter')}
      </label>
      {!window.api.remote && (
        <>
          <div className="profile-row">
            <div className="segmented">
              <button className="seg-btn" onClick={() => void onExport().then(setExported)}>
                {t('profileExport')}
              </button>
              <button className="seg-btn" onClick={onImport}>
                {t('profileImport')}
              </button>
            </div>
            {exported && <span className="wl-hint small">{t('profileExported')}</span>}
          </div>
          <div className="wl-hint small">{t('profileFileNote')}</div>
        </>
      )}
      {error && <div className="profile-error">{error}</div>}
    </div>
  )
}

export default ProfilesSection
