// AI agents connected to the app (docs/agents.md). One catalogue of tools (main/agent/tools.ts) reached three ways:
// MCP over stdio (Claude Desktop, through resources/mcp/mycharts-mcp.cjs), MCP over HTTP (route /mcp of the local
// server) and the in-app Agent panel. Each outside agent has its own token with scopes; the server token is never used.

import type { RemoteCall } from './server'

// read: market data and the state of the charts · chart: change the charts (symbol, indicators, drawings) ·
// write: watchlists and alerts · script: propose a script, which the person accepts or rejects in the app
export type AgentScope = 'read' | 'chart' | 'write' | 'script'
export const AGENT_SCOPES: readonly AgentScope[] = ['read', 'chart', 'write', 'script']
export const isAgentScope = (v: unknown): v is AgentScope =>
  typeof v === 'string' && (AGENT_SCOPES as readonly string[]).includes(v)

export const MAX_AGENT_TOKENS = 20
export const MAX_AGENT_LOG = 300
export const MAX_PROPOSALS = 30

export interface AgentTokenView {
  id: string
  name: string
  scopes: AgentScope[] // always holds 'read'
  chartId?: string // limited to one chart (CellConfig.id of the chart); absent = every chart
  chartLabel?: string // what that chart showed when the token was made ("BTCUSDT 4h"), for the list
  createdAt: number
  lastUsed?: number
  expiresAt?: number
}

export interface AgentCreateRequest {
  name: string
  scopes: AgentScope[]
  chartId?: string
  chartLabel?: string
  days?: number // the token expires after this many days (absent = never)
}

// Shown once, when the token is made: the token itself is never stored in clear and cannot be read again
export interface AgentSetup {
  token: string
  mcpUrl: string // http://127.0.0.1:<port>/mcp (header Authorization: Bearer <token>)
  stdioConfig: string // the "mcpServers" JSON of a desktop AI app that starts MCP servers itself (stdio bridge)
  prompt: string // a sentence to paste in any agent: read llms.txt, use this token
}
export type AgentCreateResponse =
  { ok: true; view: AgentTokenView; setup: AgentSetup } | { ok: false; error: string }

// A call that changed something (chart, write and script scopes), or a refused one
export interface AgentLogEntry {
  time: number
  agent: string // token name, or "Agent panel"
  tool: string
  summary: string
  ok: boolean
}

// A script an agent wrote: nothing runs until the person accepts it in the Agent panel (saved as a personal script)
export interface ScriptProposal {
  id: string
  name: string
  source: string // never named `code`: main/indicators/scriptTrust.ts trusts every `code` field it finds in the profile
  note?: string
  replaces?: string // script id the agent suggests to change (shown as a diff against its code)
  agent: string
  createdAt: number
}

export interface AgentStatus {
  paused: boolean // "Stop all agents": every token and the panel are refused until switched back on
  server: { running: boolean; enabled: boolean; port: number; bind: 'lan' | 'local' }
  tokens: AgentTokenView[]
  log: AgentLogEntry[] // newest first
  remoteCalls: RemoteCall[] // calls of the other devices to the local server, newest first
  proposals: ScriptProposal[]
}

// ---------- The window acts for the agent (main/agent/bridge.ts → renderer lib/agentBridge.ts) ----------
export type AgentUiAction =
  | 'state'
  | 'chartOf'
  | 'setChart'
  | 'focusChart'
  | 'setGrid'
  | 'selectTab'
  | 'listScripts'
  | 'scriptCode'
  | 'addIndicator'
  | 'removeIndicator'
  | 'setInputs'
  | 'listDrawings'
  | 'addDrawing'
  | 'removeDrawings'

export interface AgentUiRequest {
  id: string
  action: AgentUiAction
  args: Record<string, unknown> // `lock`: the chart id the token is limited to (set by the main process only)
}
export interface AgentUiReply {
  id: string
  ok: boolean
  result?: unknown
  error?: string
}

// ---------- Agent panel (in-app chat) ----------
export type ChatProviderId =
  'ollama' | 'anthropic' | 'openai' | 'openrouter' | 'groq' | 'gemini' | 'custom'

export interface ChatProviderDef {
  id: ChatProviderId
  label: string
  baseUrl: string // Ollama's own address, an OpenAI-compatible base (…/v1), or the Anthropic API
  model: string // suggested model
  needsKey: boolean
  local: boolean // false: what the agent reads (prices, charts) is sent to that company
}

export const CHAT_PROVIDERS: readonly ChatProviderDef[] = [
  {
    id: 'ollama',
    label: 'Ollama (this PC)',
    baseUrl: 'http://127.0.0.1:11434',
    model: 'qwen3:14b',
    needsKey: false,
    local: true
  },
  {
    id: 'anthropic',
    label: 'Anthropic',
    baseUrl: 'https://api.anthropic.com/v1',
    model: 'claude-sonnet-5-5',
    needsKey: true,
    local: false
  },
  {
    id: 'openai',
    label: 'OpenAI',
    baseUrl: 'https://api.openai.com/v1',
    model: 'gpt-5-mini',
    needsKey: true,
    local: false
  },
  {
    id: 'openrouter',
    label: 'OpenRouter',
    baseUrl: 'https://openrouter.ai/api/v1',
    model: 'qwen/qwen3-235b-a22b:free',
    needsKey: true,
    local: false
  },
  {
    id: 'groq',
    label: 'Groq',
    baseUrl: 'https://api.groq.com/openai/v1',
    model: 'llama-3.3-70b-versatile',
    needsKey: true,
    local: false
  },
  {
    id: 'gemini',
    label: 'Google Gemini',
    baseUrl: 'https://generativelanguage.googleapis.com/v1beta/openai',
    model: 'gemini-2.5-flash',
    needsKey: true,
    local: false
  },
  {
    id: 'custom',
    label: 'Other (OpenAI-compatible)',
    baseUrl: 'http://127.0.0.1:1234/v1',
    model: '',
    needsKey: false,
    local: true
  }
]
export const chatProvider = (id: ChatProviderId): ChatProviderDef =>
  CHAT_PROVIDERS.find((p) => p.id === id) ?? CHAT_PROVIDERS[0]

export interface ChatSettings {
  provider: ChatProviderId
  model: string
  baseUrl: string
  scopes: AgentScope[] // what the panel's agent may do (read always)
}

export interface ChatSettingsView extends ChatSettings {
  hasKey: Partial<Record<ChatProviderId, boolean>> // a key is saved for this provider (the key never leaves the main process)
}

export const DEFAULT_CHAT_SETTINGS: ChatSettings = {
  provider: 'ollama',
  model: 'qwen3:14b',
  baseUrl: 'http://127.0.0.1:11434',
  scopes: ['read', 'chart', 'write', 'script']
}

export type ChatRole = 'user' | 'assistant' | 'tool'
export interface ChatMessage {
  id: string
  role: ChatRole
  text: string
  tool?: { name: string; args: string; ok?: boolean } // role 'tool': one call and its outcome (text = short result)
  time: number
}

export type ChatEvent =
  | { kind: 'message'; message: ChatMessage }
  | { kind: 'busy'; busy: boolean }
  | { kind: 'progress'; text: string } // the model's answer while it is being written (Ollama)
  | { kind: 'error'; error: string }
  | { kind: 'cleared' }

export interface ChatSendRequest {
  text: string
}
