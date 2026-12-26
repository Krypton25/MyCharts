import { useState } from 'react'
import { t } from '../i18n'
import InfoDot from './InfoDot'
import Steps from './Steps'
import { askConfirm } from './ConfirmHost'
import type { ServerStatus, TunnelState } from '../../../shared/server'

const DNS_PAGE = 'https://login.tailscale.com/admin/dns'

// Server popover: the private https address of the PC, asked by the browsers for the notifications
function TailscaleHttpsRow({
  tailscale,
  onChange
}: {
  tailscale: TunnelState
  onChange: (s: ServerStatus) => void
}): React.JSX.Element | null {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const { https, running, url: name = '' } = tailscale
  if (!running || !https) return null
  // The exact command is shown first, like the install
  const turn = async (on: boolean): Promise<void> => {
    if (on) {
      const cmd = await window.api.server.httpsCmd()
      const text = t('srvHttpsAsk').replace('{cmd}', cmd).replace('{name}', name)
      if (!(await askConfirm(text, { yes: t('srvHttpsYes'), danger: false }))) return
    }
    setBusy(true)
    const r = await window.api.server.setHttps(on)
    setError(r.ok ? '' : r.message)
    onChange(await window.api.server.status())
    setBusy(false)
  }
  const usable = https === 'on' || https === 'off'
  return (
    <>
      <label className="al-check">
        <input
          type="checkbox"
          checked={https === 'on'}
          disabled={busy || !usable}
          onChange={(e) => void turn(e.target.checked)}
        />{' '}
        {t('srvHttps')} <InfoDot text={t('srvHttpsTip')} align="right" />
      </label>
      {https === 'needsAccount' && (
        <Steps
          items={[
            t('srvHttpsStepName').replace('{name}', name),
            <>
              {t('srvHttpsStepAccount')}{' '}
              <a href={DNS_PAGE} target="_blank" rel="noreferrer">
                {t('srvHttpsOpen')}
              </a>
            </>,
            t('srvHttpsStepBack')
          ]}
        />
      )}
      {https === 'on' && <span>{t('srvHttpsNext')}</span>}
      {https === 'taken' && <span>{t('srvHttpsTaken')}</span>}
      {error && <span className="srv-warn">{error}</span>}
    </>
  )
}

export default TailscaleHttpsRow
