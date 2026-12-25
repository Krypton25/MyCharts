import { useEffect, useState } from 'react'
import { t } from '../i18n'
import SettingHeader from './SettingHeader'
import { SettingRow } from './SettingParts'
import ConfirmButton from './ConfirmButton'
import { blockId } from '../lib/settingsBlocks'
import { formatDateTime } from '../lib/format'
import { errorText } from '../../../shared/values'
import { webhookUrlProblem, type WebhookState } from '../../../shared/webhook'

// Settings > System: the address the alerts can be sent to (main/alerts/webhook.ts), and the secret that signs them
function WebhookSettings(): React.JSX.Element {
  const [state, setState] = useState<WebhookState | null>(null)
  const [url, setUrl] = useState('')
  const [secret, setSecret] = useState('')
  const [error, setError] = useState('')

  useEffect(() => {
    void window.api.webhook.state().then((s) => {
      setState(s)
      setUrl(s.url)
    })
  }, [])

  const run = (job: Promise<WebhookState>): void => {
    setError('')
    job.then(setState).catch((e: unknown) => setError(errorText(e)))
  }
  const saveUrl = (): void => {
    const next = url.trim()
    if (next === state?.url) return
    const problem = next === '' ? null : webhookUrlProblem(next)
    if (problem) return setError(t(problem === 'plain' ? 'whPlain' : 'whInvalid'))
    run(window.api.webhook.setUrl(next))
  }
  const newSecret = (): void => {
    void window.api.webhook.newSecret().then((value) => {
      setSecret(value)
      run(window.api.webhook.state())
    })
  }
  const last = state?.last

  return (
    <div className="setting" id={blockId('webhook')}>
      <SettingHeader title={t('whTitle')} info={[t('whInfo'), t('whInfoSecret')]} />
      <SettingRow label={t('whUrl')}>
        <input
          className="wl-input name"
          value={url}
          placeholder="http://127.0.0.1:8787/signal"
          spellCheck={false}
          onChange={(e) => setUrl(e.target.value)}
          onBlur={saveUrl}
          onKeyDown={(e) => e.key === 'Enter' && saveUrl()}
        />
      </SettingRow>
      <SettingRow label={t('whSecret')}>
        {secret ? (
          <>
            <input
              className="wl-input name"
              value={secret}
              readOnly
              onFocus={(e) => e.target.select()}
            />
            <button className="pill" onClick={() => void navigator.clipboard.writeText(secret)}>
              {t('whCopy')}
            </button>
          </>
        ) : state?.hasSecret ? (
          <ConfirmButton
            className="pill"
            label={t('whReplace')}
            armedLabel={t('confirmYes')}
            armedTitle={t('whReplaceTip')}
            onConfirm={newSecret}
          />
        ) : (
          <button className="pill" onClick={newSecret}>
            {t('whCreate')}
          </button>
        )}
      </SettingRow>
      {secret && <div className="wl-hint small">{t('whOnce')}</div>}
      <SettingRow label={t('whStatus')}>
        <button
          className="pill"
          disabled={!state?.url || !state.hasSecret}
          onClick={() => run(window.api.webhook.test())}
        >
          {t('alTest')}
        </button>
        <span className="wl-hint small">
          {last ? `${last.ok ? '✓' : '✗'} ${last.text} · ${formatDateTime(last.at)}` : t('whNever')}
          {state &&
            state.waiting > 0 &&
            ` · ${t('whWaiting').replace('{n}', String(state.waiting))}`}
        </span>
      </SettingRow>
      {error && <div className="wl-error">{error}</div>}
    </div>
  )
}

export default WebhookSettings
