import { app } from 'electron'
import { copyFileSync } from 'fs'
import { join } from 'path'
import { handle } from '../rpc'
import { onServerStatus, serverStatus } from '../server/server'
import { clearRemoteCalls, listRemoteCalls, onRemoteLog } from '../server/remoteLog'
import { sendToWindow } from '../window'
import {
  addLog,
  clearLog,
  createToken,
  isPaused,
  listLog,
  listProposals,
  listTokens,
  onAgentChange,
  removeProposal,
  revokeToken,
  setPaused
} from './state'
import {
  chatHistory,
  chatSettingsView,
  clearChat,
  listModels,
  sendChat,
  setChatKey,
  setChatSettings,
  stopChat
} from './chat'
import type {
  AgentCreateRequest,
  AgentCreateResponse,
  AgentStatus,
  ChatProviderId,
  ChatSettings
} from '../../shared/agent'
import { errorText } from '../../shared/values'

// Window-only channels of the agents (never in rpcAllow.ts: a browser cannot make tokens nor read the log)

// The stdio bridge: unpacked from the asar archive in the installed app (electron-builder asarUnpack resources/**).
// A Linux AppImage is mounted in another folder at each start: the other app is given the AppImage itself and a copy of
// the bridge in the data folder.
const APPIMAGE = process.env.APPIMAGE
const BRIDGE = 'mycharts-mcp.cjs'
const packedBridge = (): string =>
  join(app.getAppPath(), 'resources', 'mcp', BRIDGE).replace(
    /app\.asar([\\/])/,
    'app.asar.unpacked$1'
  )
function bridgePath(): string {
  if (!APPIMAGE) return packedBridge()
  const copy = join(app.getPath('userData'), BRIDGE)
  copyFileSync(packedBridge(), copy)
  return copy
}

function status(): AgentStatus {
  const s = serverStatus()
  return {
    paused: isPaused(),
    server: {
      running: s.running,
      enabled: s.settings.enabled,
      port: s.settings.port,
      bind: s.settings.bind
    },
    tokens: listTokens(),
    log: listLog().slice(0, 100),
    remoteCalls: listRemoteCalls(),
    proposals: listProposals()
  }
}

function create(req: AgentCreateRequest): AgentCreateResponse {
  try {
    const { token, view } = createToken(req)
    const port = serverStatus().settings.port
    const mcpUrl = `http://127.0.0.1:${port}/mcp`
    const stdioConfig = JSON.stringify(
      {
        mcpServers: {
          mycharts: {
            command: APPIMAGE ?? process.execPath,
            args: [bridgePath()],
            env: { ELECTRON_RUN_AS_NODE: '1', MYCHARTS_URL: mcpUrl, MYCHARTS_TOKEN: token }
          }
        }
      },
      null,
      2
    )
    const prompt = `Connect to my MyCharts app: read http://127.0.0.1:${port}/llms.txt, then use its MCP server at ${mcpUrl} with the header "Authorization: Bearer ${token}".${view.chartId ? ` You are limited to the chart ${view.chartLabel ?? ''}.` : ''}`
    addLog({
      agent: view.name,
      tool: 'token',
      summary: `made (${view.scopes.join(', ')})`,
      ok: true
    })
    return { ok: true, view, setup: { token, mcpUrl, stdioConfig, prompt } }
  } catch (e) {
    return { ok: false, error: errorText(e) }
  }
}

export function registerAgentIpc(): void {
  const changed = (): void => sendToWindow('agent:changed', null)
  onAgentChange(changed)
  onServerStatus(changed)
  onRemoteLog(changed)

  handle('agent:status', (): AgentStatus => status())
  handle('agent:create', (_e, req: AgentCreateRequest): AgentCreateResponse => create(req))
  handle('agent:revoke', (_e, id: string): void => {
    const name = listTokens().find((t) => t.id === id)?.name
    revokeToken(String(id))
    if (name) addLog({ agent: name, tool: 'token', summary: 'revoked', ok: true })
  })
  handle('agent:setPaused', (_e, paused: boolean): void => setPaused(paused === true))
  handle('agent:clearLog', (): void => clearLog())
  handle('agent:clearRemoteLog', (): void => clearRemoteCalls())
  handle('agent:proposalDone', (_e, req: { id: string; accepted: boolean }): void => {
    const p = listProposals().find((x) => x.id === req?.id)
    if (!p) return
    removeProposal(p.id)
    addLog({
      agent: p.agent,
      tool: 'propose_script',
      summary: `${p.name}: ${req.accepted ? 'accepted' : 'rejected'}`,
      ok: true
    })
  })

  handle('agent:chatSettings', () => chatSettingsView())
  handle('agent:setChatSettings', (_e, patch: Partial<ChatSettings>) =>
    setChatSettings(patch ?? {})
  )
  handle('agent:setChatKey', (_e, req: { provider: ChatProviderId; key: string }) =>
    setChatKey(req.provider, String(req.key ?? ''))
  )
  handle('agent:models', () => listModels())
  handle('agent:chatHistory', () => chatHistory())
  handle('agent:chatSend', (_e, text: string): void => void sendChat(String(text ?? '')))
  handle('agent:chatStop', (): void => stopChat())
  handle('agent:chatClear', (): void => clearChat())
}
