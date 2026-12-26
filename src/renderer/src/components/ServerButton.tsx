import { useEffect, useState } from 'react'
import { t } from '../i18n'
import { usePopover } from '../lib/usePopover'
import InfoDot from './InfoDot'
import QrCode from './QrCode'
import { CopyIcon, RefreshIcon, ServerIcon } from './Icons'
import Segmented from './Segmented'
import BackgroundSettings from './BackgroundSettings'
import { askConfirm } from './ConfirmHost'
import type { ServerStatus } from '../../../shared/server'
import { copyText } from '../lib/clipboard'
import TailscaleHttpsRow from './TailscaleHttpsRow'
import PushDevices from './PushDevices'
import { IS_MAC, OS_NAME } from '../lib/platform'

// Server button of the top bar (desktop window only). Its dot: grey = off, green = listening, red = could not listen.
// The popover starts / stops the API of main/server/server.ts, shows the addresses to type in a client, the token, and the two ways to reach the PC from outside without opening a port:
// Tailscale (private network between your devices) or a Cloudflare quick tunnel (public https address).
function ServerButton(): React.JSX.Element {
  const pop = usePopover()
  const [st, setSt] = useState<ServerStatus | null>(null)
  const [token, setToken] = useState<string | null>(null) // shown only on demand
  const [portText, setPortText] = useState('')
  const [copied, setCopied] = useState<string | null>(null)
  // QR code of the web link (token included) of one address, shown on demand under its row
  const [qr, setQr] = useState<{ url: string; link: string } | null>(null)
  const [tsBusy, setTsBusy] = useState(false)
  const [tsMsg, setTsMsg] = useState<string | null>(null)
  // The exact command is shown first: nothing runs without a yes
  const installTs = async (): Promise<void> => {
    const cmd = await window.api.server.tailscaleCmd()
    if (
      !(await askConfirm(t('srvTsInstallAsk').replace('{cmd}', cmd), {
        yes: t('srvTsInstallYes'),
        danger: false
      }))
    )
      return
    setTsBusy(true)
    setTsMsg(null)
    const r = await window.api.server.installTailscale()
    setTsMsg(r.message)
    setSt(await window.api.server.detect())
    setTsBusy(false)
  }

  const newToken = async (): Promise<void> => {
    if (!(await askConfirm(t('srvNewAsk'), { yes: t('srvNewYes') }))) return
    setQr(null)
    setToken(await window.api.server.newToken())
  }

  useEffect(() => {
    void window.api.server.status().then(setSt)
    return window.api.server.onStatus(setSt)
  }, [])
  useEffect(() => {
    if (pop.open) return void window.api.server.status().then(setSt)
    setToken(null)
    setQr(null) // it holds the token
  }, [pop.open])
  useEffect(() => {
    if (st) setPortText(String(st.settings.port))
  }, [st?.settings.port]) // eslint-disable-line react-hooks/exhaustive-deps

  const copy = (text: string, what: string): void => {
    void copyText(text).then(() => {
      setCopied(what)
      window.setTimeout(() => setCopied((c) => (c === what ? null : c)), 1500)
    })
  }
  const set = (patch: Parameters<typeof window.api.server.set>[0]): void => {
    void window.api.server.set(patch).then(setSt)
  }

  const running = st?.running === true
  // The light says whether the server is listening (green), not whether someone is connected
  const light = st?.error ? 'error' : running ? 'ok' : 'off'
  const state = t(st?.error ? 'srvStateError' : running ? 'srvStateOn' : 'srvStateOff')
  const tip = `${state}. ${t('serverTip')}`
  const first = st?.addresses[0]?.url
  const sample = `curl -H "Authorization: Bearer ${token ?? '<token>'}" "${first ?? 'http://IP:PORT'}/api/quotes?symbols=binance:BTCUSDT"`

  return (
    <div className="server-wrap" ref={pop.ref}>
      <button
        className={'icon-btn bar-icon' + (pop.open ? ' open' : '')}
        title={tip}
        aria-label={tip}
        aria-expanded={pop.open}
        onClick={() => pop.setOpen(!pop.open)}
      >
        <ServerIcon />
        <span className={'state-dot ' + light} />
      </button>
      {pop.open && st && (
        <div className="server-pop" ref={pop.popRef}>
          <div className="srv-head">
            <span className="server-pop-title">{t('srvTitle')}</span>
            <InfoDot text={[t('srvAbout1'), t('srvAbout2')]} align="right" />
            <button
              className={'pill' + (st.settings.enabled ? ' on' : '')}
              title={t('srvSwitchTip')}
              onClick={() => set({ enabled: !st.settings.enabled })}
            >
              {st.settings.enabled ? t('srvOn') : t('srvOff')}
            </button>
          </div>
          <div className="srv-status">
            {st.error
              ? st.error
              : running
                ? t('srvListening')
                    .replace('{port}', String(st.settings.port))
                    .replace('{n}', String(st.clientCount))
                    .replace('{r}', String(st.requests))
                : t('srvStopped')}
          </div>

          {running && st.addresses.length > 0 && (
            <div className="srv-block">
              <div className="srv-label">{t('srvAddresses')}</div>
              {st.addresses.map((a) => (
                <div key={a.url} className="srv-row">
                  <span className="srv-name">{a.label}</span>
                  <code>{a.url}</code>
                  <button
                    className="icon-btn"
                    title={t('srvCopy')}
                    onClick={() => copy(a.url, a.url)}
                  >
                    {copied === a.url ? '✓' : <CopyIcon />}
                  </button>
                  <button
                    className="icon-btn"
                    title={t('srvCopyWeb')}
                    onClick={() =>
                      void window.api.server
                        .token()
                        .then((tk) => copy(`${a.url}/?token=${tk}`, 'web:' + a.url))
                    }
                  >
                    {copied === 'web:' + a.url ? '✓' : '🔗'}
                  </button>
                  <button
                    className={'icon-btn' + (qr?.url === a.url ? ' active' : '')}
                    title={t('srvQrTip')}
                    aria-pressed={qr?.url === a.url}
                    onClick={() =>
                      qr?.url === a.url
                        ? setQr(null)
                        : void window.api.server
                            .token()
                            .then((tk) => setQr({ url: a.url, link: `${a.url}/?token=${tk}` }))
                    }
                  >
                    ▦
                  </button>
                </div>
              ))}
              {qr && st.addresses.some((a) => a.url === qr.url) && (
                <div className="srv-qr">
                  <QrCode text={qr.link} />
                  <div className="srv-qr-hint">{t('srvQrHint').replace('{url}', qr.url)}</div>
                </div>
              )}
            </div>
          )}

          <div className="srv-block">
            <div className="srv-label">
              {t('srvToken')} <InfoDot text={t('srvTokenTip')} align="right" />
            </div>
            <div className="srv-warn">⚠ {t('srvTokenWarn')}</div>
            <div className="srv-row">
              <code className="srv-token">{token ?? '•'.repeat(24)}</code>
              <button
                className="pill"
                onClick={() =>
                  token ? setToken(null) : void window.api.server.token().then(setToken)
                }
              >
                {token ? t('srvHide') : t('srvShow')}
              </button>
              <button
                className="pill"
                onClick={() => void window.api.server.token().then((tk) => copy(tk, 'token'))}
              >
                {copied === 'token' ? '✓' : t('srvCopy')}
              </button>
              <button className="pill" title={t('srvNewTip')} onClick={() => void newToken()}>
                {t('srvNew')}
              </button>
            </div>
            <div className="srv-row">
              <code className="srv-sample">{sample}</code>
              <button
                className="icon-btn"
                title={t('srvCopy')}
                onClick={() => copy(sample, 'sample')}
              >
                {copied === 'sample' ? '✓' : <CopyIcon />}
              </button>
            </div>
          </div>

          <div className="srv-block">
            <div className="srv-label">{t('srvWhere')}</div>
            <Segmented
              value={st.settings.bind}
              options={[
                { value: 'lan', label: t('srvBindLan') },
                { value: 'local', label: t('srvBindLocal') }
              ]}
              onChange={(bind) => set({ bind })}
            />
            <label className="al-field">
              <span className="st-label">{t('srvPort')}</span>
              <input
                className="wl-input"
                style={{ width: 70 }}
                inputMode="numeric"
                value={portText}
                onChange={(e) => setPortText(e.target.value.replace(/\D/g, '').slice(0, 5))}
                onBlur={() => {
                  const p = Number(portText)
                  if (p >= 1024 && p <= 65535 && p !== st.settings.port) set({ port: p })
                  else setPortText(String(st.settings.port))
                }}
              />
            </label>
            <label className="al-check">
              <input
                type="checkbox"
                checked={st.settings.remoteScripts}
                onChange={(e) => set({ remoteScripts: e.target.checked })}
              />{' '}
              {t('srvScripts')} <InfoDot text={t('srvScriptsTip')} align="right" />
            </label>
          </div>

          <div className="srv-block">
            <div className="srv-label">
              {t('srvRecommended')}
              <InfoDot text={t('srvRecommendedTip')} align="right" />
            </div>
            <BackgroundSettings />
          </div>

          <div className="srv-block">
            <div className="srv-label">
              {t('srvRemote')}
              <button
                className="icon-btn"
                title={t('srvDetect')}
                onClick={() => void window.api.server.detect().then(setSt)}
              >
                <RefreshIcon />
              </button>
            </div>
            <div className="srv-tunnel">
              <b>Tailscale</b>
              {st.tailscale.installed ? (
                st.tailscale.running && st.tailscale.ip ? (
                  <span>{t('srvTsReady').replace('{ip}', st.tailscale.ip)}</span>
                ) : (
                  <span>{t('srvTsStopped')}</span>
                )
              ) : (
                <>
                  <span>{t('srvTsMissing')}</span>
                  {/* winget on Windows; elsewhere the command to type, the app does not install for you */}
                  {OS_NAME === 'Windows' ? (
                    <button className="pill" disabled={tsBusy} onClick={() => void installTs()}>
                      {tsBusy ? t('srvTsInstalling') : t('srvTsInstall')}
                    </button>
                  ) : (
                    <span className="wl-hint small">
                      {t(IS_MAC ? 'srvTsInstallMac' : 'srvTsInstallLinux')}
                    </span>
                  )}
                  {tsMsg && <span className="wl-hint small">{tsMsg}</span>}
                </>
              )}
              {st.tailscale.installed && st.settings.bind === 'local' && (
                <span className="srv-warn">{t('srvTsNeedsLan')}</span>
              )}
              <span className="wl-hint small">{t('srvTsBothDevices')}</span>
              <TailscaleHttpsRow tailscale={st.tailscale} onChange={setSt} />
            </div>
            <PushDevices />
            <div className="srv-tunnel">
              <b>Cloudflare</b>
              {st.cloudflare.installed ? (
                <>
                  <label className="al-check">
                    <input
                      type="checkbox"
                      checked={st.settings.tunnel === 'cloudflare'}
                      onChange={(e) => set({ tunnel: e.target.checked ? 'cloudflare' : 'none' })}
                    />{' '}
                    {t('srvCfStart')}
                  </label>
                  {st.cloudflare.url && (
                    <div className="srv-row">
                      <code>{st.cloudflare.url}</code>
                      <button
                        className="icon-btn"
                        title={t('srvCopy')}
                        onClick={() => copy(st.cloudflare.url ?? '', 'cf')}
                      >
                        {copied === 'cf' ? '✓' : <CopyIcon />}
                      </button>
                    </div>
                  )}
                  {st.settings.tunnel === 'cloudflare' &&
                    running &&
                    !st.cloudflare.url &&
                    !st.cloudflare.error && <span>{t('srvCfWaiting')}</span>}
                  {st.cloudflare.error && <span className="srv-warn">{st.cloudflare.error}</span>}
                </>
              ) : (
                <span>{t('srvCfMissing')}</span>
              )}
            </div>
            <div className="server-pop-note">{t('srvRemoteNote')}</div>
          </div>
        </div>
      )}
    </div>
  )
}

export default ServerButton
