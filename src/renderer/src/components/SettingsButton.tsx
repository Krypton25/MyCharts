import { useEffect, useState } from 'react'
import { EDITION } from '../../../shared/edition'
import type { UpdateStatus } from '../../../shared/updates'
import { t } from '../i18n'
import { openSettings } from '../lib/settingsBlocks'

function GearIcon(): React.JSX.Element {
  return (
    <svg width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor">
      <circle cx="12" cy="12" r="8" strokeWidth="3.3" strokeDasharray="3.14 3.14" />
      <circle cx="12" cy="12" r="6.6" strokeWidth="2.2" />
      <circle cx="12" cy="12" r="2.6" strokeWidth="2" />
    </svg>
  )
}

// The gear of the tab bar. A dot on it: a newer version is published (main/updates.ts), and the Settings open there
function SettingsButton({
  shortcut,
  onOpen
}: {
  shortcut: string
  onOpen: () => void
}): React.JSX.Element {
  const [version, setVersion] = useState<string | null>(null)
  useEffect(() => {
    if (!EDITION.updates || window.api.remote) return
    const show = (s: UpdateStatus): void => setVersion(s.notify ? s.version : null)
    void window.api.updates.status().then(show)
    return window.api.updates.onChanged(show)
  }, [])
  const title = `${t('settings')} (${shortcut})`
  return (
    <button
      className={'icon-btn' + (version ? ' has-update' : '')}
      onClick={version ? () => openSettings('updates') : onOpen}
      title={version ? `${title} · ${t('updFound').replace('{v}', version)}` : title}
    >
      <GearIcon />
    </button>
  )
}

export default SettingsButton
