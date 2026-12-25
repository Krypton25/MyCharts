import { useEffect, useState } from 'react'
import { t } from '../i18n'
import { usePopover } from '../lib/usePopover'
import { askOverwrite } from '../lib/askOverwrite'
import ConfirmButton from './ConfirmButton'
import type { ProfilesState } from '../../../shared/profiles'

// Bust icon of the top bar, next to the cogwheel. The active profile saves every change by itself (the first one is
// called "Default"); here you keep a copy of the current view under a name, and load a saved one back.
function UserIcon(): React.JSX.Element {
  return (
    <svg
      width="16"
      height="16"
      viewBox="0 0 16 16"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.4"
      strokeLinecap="round"
    >
      <circle cx="8" cy="5.5" r="2.7" />
      <path d="M2.5 14c.4-3 2.6-4.6 5.5-4.6s5.1 1.6 5.5 4.6" />
    </svg>
  )
}

const DONE_MS = 4000

interface Props {
  state: ProfilesState | null
  error: string | null
  onSwitch: (id: string) => void
  onSaveCopy: (name: string, overwrite?: boolean) => Promise<boolean>
}

function ProfileMenu({ state, error, onSwitch, onSaveCopy }: Props): React.JSX.Element {
  const pop = usePopover()
  const [name, setName] = useState('')
  const [done, setDone] = useState<string | null>(null) // confirmation of the last save, shown a few seconds
  const clean = name.trim()
  // A saved profile already has this name: asks whether to replace it (askOverwrite, the rule of every save)
  const save = async (): Promise<void> => {
    if (!clean) return
    const overwrite = taken !== undefined
    if (overwrite && !(await askOverwrite(taken.name))) return
    if (!(await onSaveCopy(clean, overwrite))) return
    setName('')
    setDone(
      t(overwrite ? 'profileOverwritten' : 'profileSaved').replace(
        '{name}',
        (overwrite && taken?.name) || clean
      )
    )
  }
  // Overwrite button of a saved profile in the list: it takes the current view, keeps its name
  const overwrite = async (target: string): Promise<void> => {
    if (await onSaveCopy(target, true)) setDone(t('profileOverwritten').replace('{name}', target))
  }
  useEffect(() => {
    if (done === null) return
    const timer = window.setTimeout(() => setDone(null), DONE_MS)
    return () => window.clearTimeout(timer)
  }, [done])
  const active = state?.profiles.find((p) => p.id === state.activeId)
  // A saved profile (not the active one, which keeps the view by itself) already has this name: it can be replaced
  const taken = state?.profiles.find(
    (p) =>
      p.id !== state.activeId && p.name.toLowerCase() === clean.replace(/\s+/g, ' ').toLowerCase()
  )
  return (
    <div className="server-wrap" ref={pop.ref}>
      <button
        className={'icon-btn' + (pop.open ? ' on' : '')}
        title={t('profileMenuTip')}
        onClick={() => pop.setOpen(!pop.open)}
      >
        <UserIcon />
      </button>
      {pop.open && (
        <div className="server-pop profile-pop" ref={pop.popRef}>
          <div className="server-pop-title">
            {t('profileMenuTitle').replace('{name}', active?.name ?? '—')}
          </div>
          <div className="server-pop-note">{t('profileMenuNote')}</div>
          <div className="srv-label">{t('profileSaveAs')}</div>
          <div className="srv-row">
            <input
              className="wl-input"
              value={name}
              maxLength={40}
              placeholder={t('profileNamePlaceholder')}
              onChange={(e) => {
                setName(e.target.value)
                setDone(null)
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter') void save()
              }}
            />
            <button className="pill" disabled={!clean} onClick={() => void save()}>
              {t('profileSave')}
            </button>
          </div>
          {done && !error && <div className="srv-done">✓ {done}</div>}
          {error && (
            <div className="srv-warn profile-taken">
              <span>{error}</span>
            </div>
          )}
          <div className="srv-label">{t('profileLoad')}</div>
          {state?.profiles.map((p) => (
            <div key={p.id} className="profile-line">
              <button
                className={'profile-item' + (p.id === state.activeId ? ' active' : '')}
                onClick={() => {
                  if (p.id !== state.activeId) onSwitch(p.id)
                  pop.setOpen(false)
                }}
              >
                {p.id === state.activeId ? '✓ ' : ''}
                {p.name}
              </button>
              {p.id !== state.activeId && (
                <ConfirmButton
                  label={t('profileOverwrite')}
                  title={t('profileOverwriteTip').replace('{name}', p.name)}
                  onConfirm={() => void overwrite(p.name)}
                />
              )}
            </div>
          ))}
          <div className="server-pop-note">{t('profileManageNote')}</div>
        </div>
      )}
    </div>
  )
}

export default ProfileMenu
