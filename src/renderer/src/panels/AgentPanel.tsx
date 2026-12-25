import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { t, type TextKey } from '../i18n'
import ConfirmButton from '../components/ConfirmButton'
import { askConfirm, showNotice } from '../components/ConfirmHost'
import { askScriptReview, ScanResult } from '../components/ScriptReview'
import { runsAsCode } from '../../../shared/scriptLanguage'
import { copyText } from '../lib/clipboard'
import { formatter } from '../lib/localeSettings'
import { activeChartRef } from '../lib/agentBridge'
import {
  AGENT_SCOPES,
  CHAT_PROVIDERS,
  chatProvider,
  type AgentScope,
  type AgentSetup,
  type AgentStatus,
  type ChatMessage,
  type ChatProviderId,
  type ChatSettingsView,
  type ScriptProposal
} from '../../../shared/agent'
import type { PanelProps } from './registry'
import { idForName } from '../lib/scriptNameClash'

// AI agent panel: a chat with a model of the person's choice (main/agent/chat.ts), the connections of outside AI apps
// over MCP (one token each), the log of what agents changed, and the scripts they proposed. docs/agents.md.

const PineDiff = lazy(() => import('../components/PineDiff'))

type Tab = 'chat' | 'connect' | 'activity' | 'proposals'
const SCOPE_TEXT: Record<AgentScope, TextKey> = {
  read: 'scopeRead',
  chart: 'scopeChart',
  write: 'scopeWrite',
  script: 'scopeScript'
}
const when = (ms: number): string =>
  formatter({ dateStyle: 'medium', timeStyle: 'short' }).format(ms)

function CopyBox({
  label,
  text,
  rows = 3
}: {
  label: string
  text: string
  rows?: number
}): React.JSX.Element {
  const [done, setDone] = useState(false)
  const copy = (): void => {
    void copyText(text).then(() => {
      setDone(true)
      setTimeout(() => setDone(false), 1500)
    })
  }
  return (
    <div className="ag-copy">
      <div className="ag-copy-head">
        <span>{label}</span>
        <button className="ag-btn small" onClick={copy}>
          {done ? t('agCopied') : t('agCopy')}
        </button>
      </div>
      <textarea readOnly rows={rows} value={text} onFocus={(e) => e.currentTarget.select()} />
    </div>
  )
}

function ScopeChecks({
  value,
  onChange
}: {
  value: AgentScope[]
  onChange: (v: AgentScope[]) => void
}): React.JSX.Element {
  return (
    <div className="ag-scopes">
      {AGENT_SCOPES.map((s) => (
        <label key={s} className="ag-check">
          <input
            type="checkbox"
            checked={s === 'read' || value.includes(s)}
            disabled={s === 'read'}
            onChange={(e) =>
              onChange(e.target.checked ? [...value, s] : value.filter((x) => x !== s))
            }
          />
          {t(SCOPE_TEXT[s])}
        </label>
      ))}
    </div>
  )
}

const ClearButton = ({
  label,
  onClear
}: {
  label: string
  onClear: () => void
}): React.JSX.Element => (
  <ConfirmButton
    className="ag-btn small"
    label={label}
    armedLabel={t('confirmYes')}
    armedTitle={t('confirmDeleteTip')}
    onConfirm={onClear}
  />
)

// ---------- Chat ----------
function ChatTab({ paused }: { paused: boolean }): React.JSX.Element {
  const [messages, setMessages] = useState<ChatMessage[]>([])
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [text, setText] = useState('')
  const [settings, setSettings] = useState<ChatSettingsView | null>(null)
  const [showSettings, setShowSettings] = useState(false)
  const [models, setModels] = useState<string[]>([])
  const [modelsError, setModelsError] = useState<string | null>(null)
  const [key, setKey] = useState('')
  const [live, setLive] = useState('') // the answer while the model writes it (cleared when it is complete)
  const listRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    void window.api.agent.chat.history().then((h) => {
      setMessages(h.messages)
      setBusy(h.busy)
    })
    void window.api.agent.chat.settings().then(setSettings)
    return window.api.agent.chat.onEvent((e) => {
      if (e.kind === 'message') {
        setMessages((m) => [...m, e.message].slice(-200))
        setLive('')
      } else if (e.kind === 'progress') setLive(e.text)
      else if (e.kind === 'busy') {
        setBusy(e.busy)
        setLive('')
        if (e.busy) setError(null)
      } else if (e.kind === 'error') setError(e.error)
      else if (e.kind === 'cleared') {
        setMessages([])
        setError(null)
      }
    })
  }, [])
  useEffect(() => {
    listRef.current?.scrollTo({ top: listRef.current.scrollHeight })
  }, [messages, busy, live])

  const modelsTurn = useRef(0)
  const refreshModels = useCallback((): void => {
    setModelsError(null)
    const turn = ++modelsTurn.current
    void window.api.agent.chat.models().then((r) => {
      if (turn !== modelsTurn.current) return // another provider was picked meanwhile
      if (r.ok) setModels(r.models)
      else {
        setModels([])
        setModelsError(r.error)
      }
    })
  }, [])
  useEffect(() => {
    if (showSettings) refreshModels()
  }, [showSettings, settings?.provider, refreshModels])

  const send = (): void => {
    const q = text.trim()
    if (!q || busy) return
    setText('')
    void window.api.agent.chat.send(q)
  }
  const patch = (p: Parameters<typeof window.api.agent.chat.setSettings>[0]): void =>
    void window.api.agent.chat.setSettings(p).then(setSettings)
  const def = settings ? chatProvider(settings.provider) : null

  return (
    <div className="ag-chat">
      <div className="ag-chat-bar">
        <button
          className={'ag-btn small' + (showSettings ? ' on' : '')}
          onClick={() => setShowSettings((v) => !v)}
          title={t('agSettings')}
        >
          ⚙ {def?.label ?? ''} · {settings?.model || '—'}
        </button>
        <ClearButton label={t('agClear')} onClear={() => void window.api.agent.chat.clear()} />
      </div>
      {showSettings && settings && def && (
        <div className="ag-settings">
          <label className="ag-field">
            <span>{t('agProvider')}</span>
            <select
              value={settings.provider}
              onChange={(e) => {
                setKey('') // typed for the other one
                patch({ provider: e.target.value as ChatProviderId })
              }}
            >
              {CHAT_PROVIDERS.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.label}
                </option>
              ))}
            </select>
          </label>
          <label className="ag-field">
            <span>{t('agModel')}</span>
            <input
              list="ag-models"
              defaultValue={settings.model}
              key={settings.provider + settings.model}
              onBlur={(e) => e.target.value !== settings.model && patch({ model: e.target.value })}
            />
            <datalist id="ag-models">
              {models.map((m) => (
                <option key={m} value={m} />
              ))}
            </datalist>
          </label>
          <div className="ag-models">
            <button className="ag-btn small" onClick={refreshModels}>
              {t('agRefreshModels')}
            </button>
            {modelsError ? (
              <span className="ag-err">{modelsError}</span>
            ) : (
              <span className="ag-muted">
                {models.length ? `${t('agModels')}: ${models.slice(0, 12).join(', ')}` : ''}
              </span>
            )}
          </div>
          <label className="ag-field">
            <span>{t('agBaseUrl')}</span>
            <input
              defaultValue={settings.baseUrl}
              key={settings.provider + settings.baseUrl}
              onBlur={(e) =>
                e.target.value !== settings.baseUrl && patch({ baseUrl: e.target.value })
              }
            />
          </label>
          {(def.needsKey || def.id === 'custom') && (
            <div className="ag-field">
              <span>{t('agApiKey')}</span>
              <div className="ag-row">
                <input
                  type="password"
                  value={key}
                  placeholder={settings.hasKey[def.id] ? t('agKeySaved') : t('agKeyNone')}
                  onChange={(e) => setKey(e.target.value)}
                />
                <button
                  className="ag-btn small"
                  disabled={!key.trim()}
                  onClick={() =>
                    void window.api.agent.chat.setKey(def.id, key).then((v) => {
                      setSettings(v)
                      setKey('')
                      refreshModels()
                    })
                  }
                >
                  {t('agSaveKey')}
                </button>
                {settings.hasKey[def.id] && (
                  <button
                    className="ag-btn small"
                    onClick={() => void window.api.agent.chat.setKey(def.id, '').then(setSettings)}
                  >
                    {t('agClearKey')}
                  </button>
                )}
              </div>
            </div>
          )}
          <p className={def.local ? 'ag-muted' : 'ag-warn'}>
            {def.local
              ? def.id === 'ollama'
                ? t('agLocalHint')
                : ''
              : t('agCloudWarn').replace('{name}', def.label)}
          </p>
          <div className="ag-field">
            <span>{t('agScopes')}</span>
            <ScopeChecks value={settings.scopes} onChange={(scopes) => patch({ scopes })} />
          </div>
        </div>
      )}
      <div className="ag-messages" ref={listRef}>
        {messages.length === 0 && <p className="ag-muted ag-empty">{t('agEmpty')}</p>}
        {messages.map((m) =>
          m.role === 'tool' ? (
            <div
              key={m.id}
              className={'ag-tool' + (m.tool?.ok === false ? ' bad' : '')}
              title={m.text}
            >
              <span className="ag-tool-name">{m.tool?.name}</span>
              <span className="ag-tool-args">{m.tool?.args}</span>
              <span className="ag-tool-res">
                {m.tool?.ok === false ? t('agToolErr') : t('agToolOk')}
              </span>
            </div>
          ) : (
            <div key={m.id} className={'ag-msg ' + m.role}>
              {m.text}
            </div>
          )
        )}
        {busy && live && <div className="ag-msg assistant">{live}</div>}
        {busy && <div className="ag-muted ag-busy">{t('agThinking')}</div>}
        {error && <div className="ag-err ag-msg-err">{error}</div>}
      </div>
      <div className="ag-input">
        <textarea
          value={text}
          rows={3}
          disabled={paused}
          placeholder={t('agPlaceholder')}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.shiftKey) {
              e.preventDefault()
              send()
            }
          }}
        />
        {busy ? (
          <button className="ag-btn" onClick={() => void window.api.agent.chat.stop()}>
            {t('agStop')}
          </button>
        ) : (
          <button className="ag-btn primary" disabled={!text.trim() || paused} onClick={send}>
            {t('agSend')}
          </button>
        )}
      </div>
    </div>
  )
}

// ---------- Connections ----------
const EXPIRY: { days: number; key: TextKey }[] = [
  { days: 0, key: 'agExpiryNever' },
  { days: 1, key: 'agExpiryDay' },
  { days: 7, key: 'agExpiryWeek' },
  { days: 30, key: 'agExpiryMonth' }
]

function ConnectTab({ status }: { status: AgentStatus }): React.JSX.Element {
  const [name, setName] = useState('')
  const [scopes, setScopes] = useState<AgentScope[]>(['read', 'chart'])
  const [limit, setLimit] = useState(false)
  const [days, setDays] = useState(0)
  const [setup, setSetup] = useState<AgentSetup | null>(null)
  const [error, setError] = useState<string | null>(null)
  const chart = activeChartRef()
  const { server } = status

  const create = (): void => {
    setError(null)
    void window.api.agent
      .create({
        name: name.trim() || t('agNamePlaceholder').replace(/^e\.g\.\s*/, ''),
        scopes,
        ...(limit && chart ? { chartId: chart.id, chartLabel: chart.label } : {}),
        ...(days ? { days } : {})
      })
      .then((r) => {
        if (r.ok) {
          setSetup(r.setup)
          setName('')
        } else setError(r.error)
      })
  }
  const revoke = async (id: string, label: string): Promise<void> => {
    if (
      await askConfirm(t('agRevokeAsk').replace('{name}', label), {
        yes: t('agRevoke'),
        danger: true
      })
    )
      void window.api.agent.revoke(id)
  }

  return (
    <div className="ag-connect">
      {server.running ? (
        <p className="ag-muted">
          {t('agServerRunning').replace('{port}', String(server.port))}{' '}
          {server.bind === 'lan' ? t('agServerLan') : ''}
        </p>
      ) : (
        <div className="ag-notice">
          <p>{t('agServerOff')}</p>
          <button
            className="ag-btn primary"
            onClick={() =>
              void window.api.server.set(
                server.enabled ? { bind: 'local' } : { enabled: true, bind: 'local' }
              )
            }
          >
            {t('agServerOn')}
          </button>
        </div>
      )}

      {setup ? (
        <div className="ag-setup">
          <h4>{t('agCreatedTitle')}</h4>
          <CopyBox label={t('agSetupStdio')} text={setup.stdioConfig} rows={8} />
          <CopyBox
            label={t('agSetupHttp')}
            text={`${setup.mcpUrl}\nAuthorization: Bearer ${setup.token}`}
            rows={2}
          />
          <CopyBox label={t('agSetupPrompt')} text={setup.prompt} rows={4} />
          <button className="ag-btn" onClick={() => setSetup(null)}>
            {t('agDone')}
          </button>
        </div>
      ) : (
        <div className="ag-new">
          <h4>{t('agNewTitle')}</h4>
          <p className="ag-muted">{t('agNewHint')}</p>
          <label className="ag-field">
            <span>{t('agName')}</span>
            <input
              value={name}
              maxLength={40}
              placeholder={t('agNamePlaceholder')}
              onChange={(e) => setName(e.target.value)}
            />
          </label>
          <ScopeChecks value={scopes} onChange={setScopes} />
          {chart && (
            <label className="ag-check">
              <input type="checkbox" checked={limit} onChange={(e) => setLimit(e.target.checked)} />
              {t('agLimitChart').replace('{label}', chart.label)}
            </label>
          )}
          <label className="ag-field">
            <span>{t('agExpiry')}</span>
            <select value={days} onChange={(e) => setDays(Number(e.target.value))}>
              {EXPIRY.map((x) => (
                <option key={x.days} value={x.days}>
                  {t(x.key)}
                </option>
              ))}
            </select>
          </label>
          <button className="ag-btn primary" onClick={create}>
            {t('agCreate')}
          </button>
          {error && <p className="ag-err">{error}</p>}
        </div>
      )}

      <h4>{t('agTokens')}</h4>
      {status.tokens.length === 0 && <p className="ag-muted">{t('agNoTokens')}</p>}
      <ul className="ag-tokens">
        {status.tokens.map((tk) => {
          const expired = tk.expiresAt !== undefined && tk.expiresAt < Date.now()
          return (
            <li key={tk.id}>
              <div className="ag-token-head">
                <strong>{tk.name}</strong>
                {tk.chartLabel && <span className="ag-tag">{tk.chartLabel}</span>}
                <button className="ag-btn small danger" onClick={() => void revoke(tk.id, tk.name)}>
                  {t('agRevoke')}
                </button>
              </div>
              <div className="ag-muted">
                {tk.scopes.join(' · ')} —{' '}
                {tk.lastUsed
                  ? t('agLastUsed').replace('{when}', when(tk.lastUsed))
                  : t('agNeverUsed')}
                {tk.expiresAt !== undefined &&
                  ` — ${expired ? t('agExpired') : t('agExpires').replace('{when}', when(tk.expiresAt))}`}
              </div>
            </li>
          )
        })}
      </ul>
      {server.running && (
        <p className="ag-muted">
          {t('agLlms')}: http://127.0.0.1:{server.port}/llms.txt
        </p>
      )}
    </div>
  )
}

// ---------- Activity ----------
function ActivityTab({ status }: { status: AgentStatus }): React.JSX.Element {
  return (
    <div className="ag-activity">
      <h4>{t('agLogAgents')}</h4>
      {status.log.length === 0 ? (
        <p className="ag-muted">{t('agLogEmpty')}</p>
      ) : (
        <>
          <ClearButton label={t('agLogClear')} onClear={() => void window.api.agent.clearLog()} />
          <ul className="ag-log">
            {status.log.map((e, i) => (
              <li key={`${e.time}-${i}`} className={e.ok ? '' : 'bad'}>
                <span className="ag-muted">{when(e.time)}</span> <strong>{e.agent}</strong>{' '}
                <code>{e.tool}</code> {e.summary}
              </li>
            ))}
          </ul>
        </>
      )}
      <h4>{t('agLogRemote')}</h4>
      {status.remoteCalls.length === 0 ? (
        <p className="ag-muted">{t('agLogRemoteEmpty')}</p>
      ) : (
        <>
          <ClearButton
            label={t('agLogClear')}
            onClear={() => void window.api.agent.clearRemoteLog()}
          />
          <ul className="ag-log">
            {status.remoteCalls.map((e, i) => (
              <li key={`${e.last}-${i}`} className={e.ok ? '' : 'bad'}>
                <span className="ag-muted">{when(e.last)}</span> <strong>{e.client}</strong>{' '}
                <code>{e.call}</code> ×{e.count} {e.error}
              </li>
            ))}
          </ul>
        </>
      )}
    </div>
  )
}

// ---------- Script proposals ----------
function ProposalCard({
  p,
  indicators
}: {
  p: ScriptProposal
  indicators: PanelProps['indicators']
}): React.JSX.Element {
  const [diff, setDiff] = useState(false)
  const target = p.replaces ? indicators?.byId.get(p.replaces) : undefined
  const accept = async (): Promise<void> => {
    if (!indicators) return
    // a new script under a name already used: replace that script, or cancel (the proposal stays)
    const id = target ? target.id : await idForName(indicators.scripts, p.name)
    if (id === null) return
    const name = target?.name ?? p.name
    if (
      runsAsCode(p.source) &&
      !(await askScriptReview({
        name,
        code: p.source,
        intro: t('srAccept').replace('{agent}', p.agent),
        yes: t('agAccept')
      }))
    )
      return
    indicators.saveScript({ ...(id ? { id } : {}), name: target?.name ?? p.name, code: p.source })
    void window.api.agent.proposalDone(p.id, true)
    showNotice(t('agAccepted').replace('{name}', target?.name ?? p.name))
  }
  return (
    <li className="ag-proposal">
      <div className="ag-token-head">
        <strong>{p.name}</strong>
        {target && <span className="ag-tag">{t('agReplaces').replace('{name}', target.name)}</span>}
      </div>
      <div className="ag-muted">
        {t('agProposalBy').replace('{agent}', p.agent).replace('{when}', when(p.createdAt))}
      </div>
      {p.note && <p className="ag-note">{p.note}</p>}
      {target && (
        <button className="ag-btn small" onClick={() => setDiff((v) => !v)}>
          {diff ? t('agHideDiff') : t('agShowDiff')}
        </button>
      )}
      {diff && target ? (
        <div className="ag-diff">
          <Suspense fallback={null}>
            <PineDiff original={target.code} modified={p.source} />
          </Suspense>
        </div>
      ) : (
        <pre className="ag-code">{p.source}</pre>
      )}
      <ScanResult code={p.source} />
      <div className="ag-row">
        <button className="ag-btn primary" disabled={!indicators} onClick={() => void accept()}>
          {t('agAccept')}
        </button>
        <button className="ag-btn" onClick={() => void window.api.agent.proposalDone(p.id, false)}>
          {t('agReject')}
        </button>
      </div>
    </li>
  )
}

// ---------- Panel ----------
function AgentPanelBody({ indicators }: PanelProps): React.JSX.Element {
  const [tab, setTab] = useState<Tab>('chat')
  const [status, setStatus] = useState<AgentStatus | null>(null)

  useEffect(() => {
    const load = (): void => void window.api.agent.status().then(setStatus)
    load()
    return window.api.agent.onChanged(load)
  }, [])

  const tabs = useMemo(
    () =>
      [
        { id: 'chat', key: 'agTabChat' },
        { id: 'connect', key: 'agTabConnect' },
        { id: 'activity', key: 'agTabActivity' },
        { id: 'proposals', key: 'agTabProposals' }
      ] as { id: Tab; key: TextKey }[],
    []
  )
  const waiting = status?.proposals.length ?? 0

  return (
    <div className="ag-panel">
      <div className="ag-tabs">
        {tabs.map((x) => (
          <button
            key={x.id}
            className={'ag-tab' + (tab === x.id ? ' on' : '')}
            onClick={() => setTab(x.id)}
          >
            {t(x.key)}
            {x.id === 'proposals' && waiting > 0 && <span className="ag-badge">{waiting}</span>}
          </button>
        ))}
        {status && !status.paused && (
          <button
            className="ag-btn small danger ag-stop-all"
            title={t('agStopAllTip')}
            onClick={() => void window.api.agent.setPaused(true)}
          >
            {t('agStopAll')}
          </button>
        )}
      </div>
      {status?.paused && (
        <div className="ag-switch paused">
          <span>{t('agPaused')}</span>
          <button className="ag-btn small" onClick={() => void window.api.agent.setPaused(false)}>
            {t('agResume')}
          </button>
        </div>
      )}
      <div className="ag-body">
        {tab === 'chat' && <ChatTab paused={status?.paused ?? false} />}
        {tab === 'connect' && status && <ConnectTab status={status} />}
        {tab === 'activity' && status && <ActivityTab status={status} />}
        {tab === 'proposals' &&
          status &&
          (status.proposals.length === 0 ? (
            <p className="ag-muted">{t('agNoProposals')}</p>
          ) : (
            <ul className="ag-proposals">
              {status.proposals.map((p) => (
                <ProposalCard key={p.id} p={p} indicators={indicators} />
              ))}
            </ul>
          ))}
      </div>
    </div>
  )
}

// The agents belong to the desktop app: a browser of the local server cannot reach them (none of the channels is allowed)
export default function AgentPanel(props: PanelProps): React.JSX.Element {
  return window.api.remote ? (
    <p className="ag-muted">{t('agDesktopOnly')}</p>
  ) : (
    <AgentPanelBody {...props} />
  )
}
