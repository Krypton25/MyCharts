import { useEffect, useState } from 'react'
import { t } from '../i18n'
import { copyText } from '../lib/clipboard'
import { signInLink } from '../lib/webToken'
import { SIGN_IN_MINUTES } from '../../../shared/server'
import QrCode from './QrCode'
import SettingHeader from './SettingHeader'

// Web client, Settings > System: signs another browser or device in with a link that works once, for a few minutes. The
// token itself is never shown.
function ConnectBrowser(): React.JSX.Element {
  const [link, setLink] = useState<string | null>(null)
  const [note, setNote] = useState<string | null>(null)

  useEffect(() => {
    if (!link) return
    const timer = window.setTimeout(() => {
      setLink(null)
      setNote(t('webLinkOver'))
    }, SIGN_IN_MINUTES * 60_000)
    return () => window.clearTimeout(timer)
  }, [link])

  const create = async (): Promise<void> => {
    try {
      setLink(signInLink(await window.api.server.signInCode()))
      setNote(null)
    } catch (e) {
      setNote(e instanceof Error ? e.message : String(e))
    }
  }
  const copy = (text: string): void => {
    copyText(text).then(
      () => setNote(t('webLinkCopied')),
      () => setNote(t('webLinkNoCopy'))
    )
  }

  return (
    <div className="setting">
      <SettingHeader title={t('webLinkTitle')} info={t('webLinkInfo')} />
      <div className="srv-row">
        <button className="pill" onClick={() => void create()}>
          {link ? t('webLinkNew') : t('webLinkMake')}
        </button>
        {link && (
          <button className="pill on" onClick={() => copy(link)}>
            {t('webLinkCopy')}
          </button>
        )}
      </div>
      {link && (
        <div className="srv-qr">
          <QrCode text={link} />
          <div className="srv-qr-hint">{t('webLinkHint')}</div>
        </div>
      )}
      {note && <div className="wl-hint small">{note}</div>}
    </div>
  )
}

export default ConnectBrowser
