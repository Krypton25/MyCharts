import { useState } from 'react'
import { t, type TextKey } from '../i18n'
import { moveTo } from '../lib/webToken'
import Steps from './Steps'
import { errorText } from '../../../shared/values'
import { usePush, type PushStatus } from '../lib/push'

const WHY: Partial<Record<PushStatus, TextKey>> = {
  insecure: 'pushInsecure',
  home: 'pushHome',
  missing: 'pushMissing',
  denied: 'pushDenied'
}

// Notifications with the page closed, after the sound, vibration and banner of this device
function PushToggle(): React.JSX.Element {
  const { status, busy, error, https, toggle, test } = usePush()
  const [told, setTold] = useState<TextKey | null>(null)
  const [stuck, setStuck] = useState<string | null>(null)
  const why = https ? 'pushMove' : WHY[status]
  const note = stuck ?? error ?? (why ? t(why) : told && status === 'on' ? t(told) : null)
  const tryIt = async (): Promise<void> => {
    setTold('pushTesting')
    setTold((await test()) ? 'pushSent' : null)
  }
  const move = (address: string): Promise<void> =>
    moveTo(address).catch((e) => setStuck(errorText(e)))
  return (
    <>
      <button
        className={'pill' + (status === 'on' ? ' on' : '')}
        aria-pressed={status === 'on'}
        title={t('pushTip')}
        disabled={busy || status === 'loading' || why !== undefined}
        onClick={toggle}
      >
        {t('pushToggle')}
      </button>
      {status === 'on' && (
        <button className="pill" disabled={busy} onClick={() => void tryIt()}>
          {t('pushTest')}
        </button>
      )}
      {https && (
        <button className="pill" onClick={() => void move(https)}>
          {t('pushMoveGo')}
        </button>
      )}
      {note && <span className="wl-hint small al-device-note">{note}</span>}
      {why === 'pushInsecure' && (
        <Steps items={[t('pushStepPc'), t('pushStepPhone'), t('pushStepAllow')]} />
      )}
    </>
  )
}

export default PushToggle
