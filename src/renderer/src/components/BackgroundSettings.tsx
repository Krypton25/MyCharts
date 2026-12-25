import { useEffect, useState } from 'react'
import { t } from '../i18n'

import { OS_NAME } from '../lib/platform'

// Electron offers login items on Windows and macOS only
const LOGIN_ITEMS = OS_NAME !== 'Linux'

// "Keep running in the tray" and "Start with the system": in Settings > System and in the Server menu (both make
// the server reachable when nobody sits at the computer). Read from the main process each time it is shown.
function BackgroundSettings(): React.JSX.Element {
  const [trayMode, setTrayMode] = useState(false)
  const [startAtLogin, setStartAtLogin] = useState(false)

  useEffect(() => {
    void window.api.app.getSettings().then((s) => {
      setTrayMode(s.trayMode)
      setStartAtLogin(s.startAtLogin)
    })
  }, [])

  const save = (patch: { trayMode?: boolean; startAtLogin?: boolean }): void => {
    void window.api.app.setSettings(patch).then((s) => {
      setTrayMode(s.trayMode)
      setStartAtLogin(s.startAtLogin)
    })
  }

  return (
    <>
      <label className="al-check">
        <input
          type="checkbox"
          checked={trayMode}
          onChange={(e) => {
            setTrayMode(e.target.checked)
            save({ trayMode: e.target.checked })
          }}
        />{' '}
        {t('trayMode')}
      </label>
      {LOGIN_ITEMS && (
        <label className="al-check">
          <input
            type="checkbox"
            checked={startAtLogin}
            onChange={(e) => {
              setStartAtLogin(e.target.checked)
              save({ startAtLogin: e.target.checked })
            }}
          />{' '}
          {t('startAtLogin').replace('{os}', OS_NAME)}
        </label>
      )}
    </>
  )
}

export default BackgroundSettings
