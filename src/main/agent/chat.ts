import {
  AGENT_SCOPES,
  CHAT_PROVIDERS,
  DEFAULT_CHAT_SETTINGS,
  chatProvider,
  isAgentScope,
  type AgentScope,
  type ChatEvent,
  type ChatMessage,
  type ChatProviderId,
  type ChatSettings,
  type ChatSettingsView
} from '../../shared/agent'
import { clearKeys, getKeys, setKeys } from '../providers/keys'
import { sendToWindow } from '../window'
import { readJson, writeJson } from '../jsonFile'
import { runTool, toolsFor, type ToolDef } from './tools'
import { newId } from '../../shared/newId'
import { asRecord, errorText } from '../../shared/values'

// The Agent panel of the window: a conversation with a model of the person's choice (Ollama on this PC first, or an
// API key of theirs), using the same tools as the outside agents. Requests go straight from the main process with
// fetch: Ollama's own /api/chat, the OpenAI-compatible chat/completions (OpenAI, OpenRouter, Groq, Gemini, LM Studio…)
// or Anthropic's Messages API.

const SETTINGS_FILE = 'agent-settings.json'
const KEY_FIELD = ['key']
const keyId = (p: ChatProviderId): string => `agent-${p}`
const MAX_ROUNDS = 12 // model → tools → model… for one message of the person
const MAX_TOOL_TEXT = 12_000 // a tool result given back to the model (candles can be long)
const MAX_TURNS = 60 // turns kept in the conversation
const CALL_TIMEOUT_MS = 5 * 60_000 // a local model on a modest GPU can be slow
const OLLAMA_CTX = 16_384 // the tool list alone is a few thousand tokens: Ollama's default window is too small
const OLLAMA_KEEP_ALIVE = '30m' // loading the model can take a minute: kept in memory between questions
const OLLAMA_MAX_TOKENS = 2048 // one answer at most: a model stuck repeating itself stops there
// Ollama streams its answer: the wait is cut when nothing comes for this long (loading the model and reading a
// long conversation send nothing), not after a fixed total, so a slow model that keeps writing is never cut
const OLLAMA_IDLE_MS = 4 * 60_000

// ---------- Settings ----------
let settings: ChatSettings | null = null
function loadSettings(): ChatSettings {
  if (settings) return settings
  const raw = asRecord(readJson(SETTINGS_FILE))
  const provider = CHAT_PROVIDERS.some((p) => p.id === raw.provider)
    ? (raw.provider as ChatProviderId)
    : DEFAULT_CHAT_SETTINGS.provider
  const def = chatProvider(provider)
  const scopes = Array.isArray(raw.scopes)
    ? raw.scopes.filter(isAgentScope)
    : DEFAULT_CHAT_SETTINGS.scopes
  settings = {
    provider,
    model: typeof raw.model === 'string' ? raw.model.trim().slice(0, 120) : def.model,
    baseUrl:
      typeof raw.baseUrl === 'string' && /^https?:\/\//.test(raw.baseUrl)
        ? raw.baseUrl.trim()
        : def.baseUrl,
    scopes: [...new Set<AgentScope>(['read', ...scopes])]
  }
  return settings
}

export function chatSettingsView(): ChatSettingsView {
  const s = loadSettings()
  return {
    ...s,
    hasKey: Object.fromEntries(
      CHAT_PROVIDERS.filter((p) => p.needsKey || p.id === 'custom').map((p) => [
        p.id,
        getKeys(keyId(p.id), KEY_FIELD) !== null
      ])
    )
  }
}

export function setChatSettings(patch: Partial<ChatSettings>): ChatSettingsView {
  const cur = loadSettings()
  const next: ChatSettings = { ...cur }
  if (
    patch.provider &&
    CHAT_PROVIDERS.some((p) => p.id === patch.provider) &&
    patch.provider !== cur.provider
  ) {
    const def = chatProvider(patch.provider)
    next.provider = patch.provider
    next.model = def.model
    next.baseUrl = def.baseUrl
  }
  if (typeof patch.model === 'string') next.model = patch.model.trim().slice(0, 120)
  if (typeof patch.baseUrl === 'string' && /^https?:\/\//.test(patch.baseUrl.trim()))
    next.baseUrl = patch.baseUrl.trim()
  if (Array.isArray(patch.scopes))
    next.scopes = [...new Set<AgentScope>(['read', ...patch.scopes.filter(isAgentScope)])].sort(
      (a, b) => AGENT_SCOPES.indexOf(a) - AGENT_SCOPES.indexOf(b)
    )
  settings = next
  writeJson(SETTINGS_FILE, next)
  return chatSettingsView()
}

export function setChatKey(provider: ChatProviderId, key: string): ChatSettingsView {
  if (key.trim()) setKeys(keyId(provider), { key })
  else clearKeys(keyId(provider))
  return chatSettingsView()
}

// ---------- Conversation ----------
interface Call {
  id: string
  name: string
  args: Record<string, unknown>
}
type Turn =
  | { role: 'user'; text: string }
  | { role: 'assistant'; text: string; calls: Call[] }
  | { role: 'tool'; id: string; name: string; content: string }

let turns: Turn[] = []
let messages: ChatMessage[] = []
let abort: AbortController | null = null

const emit = (e: ChatEvent): void => sendToWindow('agent:chatEvent', e)
const say = (m: Omit<ChatMessage, 'id' | 'time'>): void => {
  const message: ChatMessage = { ...m, id: newId(), time: Date.now() }
  messages = [...messages, message].slice(-200)
  emit({ kind: 'message', message })
}

export const chatHistory = (): { messages: ChatMessage[]; busy: boolean } => ({
  messages,
  busy: abort !== null
})

export function clearChat(): void {
  abort?.abort()
  turns = [] // a new list: the exchange that stops still holds the old one
  messages = []
  emit({ kind: 'cleared' })
}

export function stopChat(): void {
  abort?.abort()
}

const SYSTEM = (): string =>
  [
    "You are the assistant built into MyCharts, a personal charting app on the user's computer (free market data, Pine Script indicators, drawings, alerts; it never trades).",
    'Use the tools to look at the charts and act on them; call get_app_state first when the question is about what is on screen.',
    'Symbols are source:SYMBOL (iex:AAPL, binance:BTCUSDT). Times are seconds UTC. Prefer run_indicator over computing indicators by hand.',
    'Scripts you write are only proposals (propose_script): the user accepts them in the Agent panel.',
    'Be brief. Answer in the language of the user. Never give personalised investment advice: describe what the data shows.',
    `Today is ${new Date().toISOString().slice(0, 10)}.`
  ].join('\n')

// ---------- Providers ----------
interface ModelAnswer {
  text: string
  calls: Call[]
}

const stripThink = (s: string): string => s.replace(/<think>[\s\S]*?<\/think>/g, '').trim()

async function post(
  url: string,
  headers: Record<string, string>,
  body: unknown,
  signal: AbortSignal
): Promise<Record<string, unknown>> {
  let res: Response
  try {
    res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...headers },
      body: JSON.stringify(body),
      signal: AbortSignal.any([signal, AbortSignal.timeout(CALL_TIMEOUT_MS)])
    })
  } catch (e) {
    if (signal.aborted) throw e
    const origin = new URL(url).origin
    throw new Error(
      url.includes(':11434')
        ? `Ollama does not answer at ${origin}: is it installed and running? (ollama.com, then: ollama pull qwen3:14b)`
        : `Cannot reach ${origin} (${errorText(e)})`,
      { cause: e }
    )
  }
  const text = await res.text()
  let json: Record<string, unknown> = {}
  try {
    json = asRecord(JSON.parse(text))
  } catch {
    // an HTML error page, a proxy message…
  }
  if (!res.ok) {
    const err = asRecord(json.error)
    const msg =
      typeof err.message === 'string'
        ? err.message
        : typeof json.error === 'string'
          ? json.error
          : text.slice(0, 300)
    throw new Error(`${res.status}: ${msg}`)
  }
  return json
}

const parseArgs = (v: unknown): Record<string, unknown> => {
  if (typeof v === 'string') {
    try {
      return asRecord(JSON.parse(v))
    } catch {
      return {}
    }
  }
  return asRecord(v)
}

// Reads Ollama's streamed answer (one JSON object per line), showing the text as it comes
async function streamOllama(
  url: string,
  body: Record<string, unknown>,
  signal: AbortSignal
): Promise<Record<string, unknown>> {
  const idle = new AbortController()
  let timer = setTimeout(() => idle.abort(), OLLAMA_IDLE_MS)
  const poke = (): void => {
    clearTimeout(timer)
    timer = setTimeout(() => idle.abort(), OLLAMA_IDLE_MS)
  }
  try {
    let res: Response
    try {
      res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
        signal: AbortSignal.any([signal, idle.signal])
      })
    } catch (e) {
      if (signal.aborted) throw e
      if (idle.signal.aborted) throw new Error('Ollama sent nothing for 4 minutes', { cause: e })
      throw new Error(
        `Ollama does not answer at ${new URL(url).origin}: is it installed and running? (ollama.com, then: ollama pull qwen3:14b)`,
        { cause: e }
      )
    }
    if (!res.ok || !res.body) {
      const text = await res.text()
      let msg = text.slice(0, 300)
      try {
        const j = asRecord(JSON.parse(text))
        if (typeof j.error === 'string') msg = j.error
      } catch {
        // not JSON
      }
      throw new Error(`${res.status}: ${msg}`)
    }
    let content = ''
    const calls: unknown[] = []
    let buffer = ''
    const decoder = new TextDecoder()
    const take = (line: string): void => {
      if (!line.trim()) return
      const j = asRecord(JSON.parse(line))
      if (typeof j.error === 'string') throw new Error(`Ollama: ${j.error}`)
      const m = asRecord(j.message)
      if (typeof m.content === 'string' && m.content) {
        content += m.content
        emit({ kind: 'progress', text: stripThink(content) })
      }
      if (Array.isArray(m.tool_calls)) calls.push(...m.tool_calls)
    }
    try {
      for await (const chunk of res.body) {
        poke()
        buffer += decoder.decode(chunk as Uint8Array, { stream: true })
        const lines = buffer.split('\n')
        buffer = lines.pop() ?? ''
        lines.forEach(take)
      }
      take(buffer)
    } catch (e) {
      if (idle.signal.aborted && !signal.aborted)
        throw new Error('Ollama sent nothing for 4 minutes', { cause: e })
      throw e
    }
    return { message: { content, tool_calls: calls } }
  } finally {
    clearTimeout(timer)
  }
}

async function askOllama(
  s: ChatSettings,
  tools: ToolDef[],
  signal: AbortSignal
): Promise<ModelAnswer> {
  const msgs: unknown[] = [{ role: 'system', content: SYSTEM() }]
  for (const t of turns)
    if (t.role === 'user') msgs.push({ role: 'user', content: t.text })
    else if (t.role === 'assistant')
      msgs.push({
        role: 'assistant',
        content: t.text,
        ...(t.calls.length
          ? { tool_calls: t.calls.map((c) => ({ function: { name: c.name, arguments: c.args } })) }
          : {})
      })
    else msgs.push({ role: 'tool', content: t.content, tool_name: t.name })
  const body = {
    model: s.model,
    messages: msgs,
    stream: true,
    keep_alive: OLLAMA_KEEP_ALIVE,
    // No hidden reasoning before each answer (Qwen3, DeepSeek-R1…): it multiplied the wait by every tool round,
    // and its text was thrown away anyway (stripThink)
    think: false,
    options: { num_ctx: OLLAMA_CTX, num_predict: OLLAMA_MAX_TOKENS },
    tools: tools.map((t) => ({
      type: 'function',
      function: { name: t.name, description: t.description, parameters: t.input }
    }))
  }
  const url = `${s.baseUrl.replace(/\/+$/, '')}/api/chat`
  // An Ollama too old for the `think` field, or a model that refuses it: asked again without it
  const json = await streamOllama(url, body, signal).catch((e: unknown) => {
    if (signal.aborted || !/think/i.test(String(e))) throw e
    const { think: _think, ...rest } = body
    return streamOllama(url, rest, signal)
  })
  const m = asRecord(json.message)
  const calls = (Array.isArray(m.tool_calls) ? m.tool_calls : []).map((c) => {
    const f = asRecord(asRecord(c).function)
    return { id: newId(), name: String(f.name ?? ''), args: parseArgs(f.arguments) }
  })
  return { text: stripThink(String(m.content ?? '')), calls }
}

async function askOpenAi(
  s: ChatSettings,
  key: string | null,
  tools: ToolDef[],
  signal: AbortSignal
): Promise<ModelAnswer> {
  const msgs: unknown[] = [{ role: 'system', content: SYSTEM() }]
  for (const t of turns)
    if (t.role === 'user') msgs.push({ role: 'user', content: t.text })
    else if (t.role === 'assistant')
      msgs.push({
        role: 'assistant',
        content: t.text || null,
        ...(t.calls.length
          ? {
              tool_calls: t.calls.map((c) => ({
                id: c.id,
                type: 'function',
                function: { name: c.name, arguments: JSON.stringify(c.args) }
              }))
            }
          : {})
      })
    else msgs.push({ role: 'tool', tool_call_id: t.id, content: t.content })
  const json = await post(
    `${s.baseUrl.replace(/\/+$/, '')}/chat/completions`,
    key ? { Authorization: `Bearer ${key}` } : {},
    {
      model: s.model,
      messages: msgs,
      tools: tools.map((t) => ({
        type: 'function',
        function: { name: t.name, description: t.description, parameters: t.input }
      }))
    },
    signal
  )
  const choice = asRecord(Array.isArray(json.choices) ? json.choices[0] : undefined)
  const m = asRecord(choice.message)
  const calls = (Array.isArray(m.tool_calls) ? m.tool_calls : []).map((c) => {
    const x = asRecord(c)
    const f = asRecord(x.function)
    return {
      id: typeof x.id === 'string' ? x.id : newId(),
      name: String(f.name ?? ''),
      args: parseArgs(f.arguments)
    }
  })
  return { text: stripThink(String(m.content ?? '')), calls }
}

async function askAnthropic(
  s: ChatSettings,
  key: string,
  tools: ToolDef[],
  signal: AbortSignal
): Promise<ModelAnswer> {
  // the roles alternate: tool results and a following question go back as one user message of several blocks
  const msgs: { role: 'user' | 'assistant'; content: unknown[] }[] = []
  const push = (role: 'user' | 'assistant', blocks: unknown[]): void => {
    const last = msgs[msgs.length - 1]
    if (last?.role === role) last.content.push(...blocks)
    else msgs.push({ role, content: blocks })
  }
  for (const t of turns)
    if (t.role === 'user') push('user', [{ type: 'text', text: t.text }])
    else if (t.role === 'assistant')
      push('assistant', [
        ...(t.text ? [{ type: 'text', text: t.text }] : []),
        ...t.calls.map((c) => ({ type: 'tool_use', id: c.id, name: c.name, input: c.args }))
      ])
    else push('user', [{ type: 'tool_result', tool_use_id: t.id, content: t.content }])
  const json = await post(
    `${s.baseUrl.replace(/\/+$/, '')}/messages`,
    { 'x-api-key': key, 'anthropic-version': '2023-06-01' },
    {
      model: s.model,
      max_tokens: 4096,
      system: SYSTEM(),
      messages: msgs,
      tools: tools.map((t) => ({ name: t.name, description: t.description, input_schema: t.input }))
    },
    signal
  )
  const blocks = (Array.isArray(json.content) ? json.content : []).map(asRecord)
  return {
    text: blocks
      .filter((b) => b.type === 'text')
      .map((b) => String(b.text ?? ''))
      .join('\n')
      .trim(),
    calls: blocks
      .filter((b) => b.type === 'tool_use')
      .map((b) => ({ id: String(b.id), name: String(b.name), args: asRecord(b.input) }))
  }
}

function ask(s: ChatSettings, tools: ToolDef[], signal: AbortSignal): Promise<ModelAnswer> {
  const def = chatProvider(s.provider)
  const key = getKeys(keyId(s.provider), KEY_FIELD)?.key ?? null
  if (def.needsKey && !key)
    throw new Error(`No API key saved for ${def.label} (⚙ of the Agent panel)`)
  if (!s.model) throw new Error('No model chosen (⚙ of the Agent panel)')
  if (s.provider === 'ollama') return askOllama(s, tools, signal)
  if (s.provider === 'anthropic') return askAnthropic(s, key as string, tools, signal)
  return askOpenAi(s, key, tools, signal)
}

// Models the provider offers (Ollama: the ones installed on this PC)
export async function listModels(): Promise<
  { ok: true; models: string[] } | { ok: false; error: string }
> {
  const s = loadSettings()
  const def = chatProvider(s.provider)
  const key = getKeys(keyId(s.provider), KEY_FIELD)?.key ?? null
  const base = s.baseUrl.replace(/\/+$/, '')
  try {
    const url = s.provider === 'ollama' ? `${base}/api/tags` : `${base}/models`
    const headers: Record<string, string> =
      s.provider === 'anthropic'
        ? { 'x-api-key': key ?? '', 'anthropic-version': '2023-06-01' }
        : key
          ? { Authorization: `Bearer ${key}` }
          : {}
    if (def.needsKey && !key) return { ok: false, error: 'No API key saved' }
    const res = await fetch(url, { headers, signal: AbortSignal.timeout(10_000) })
    if (!res.ok) return { ok: false, error: `${res.status} ${res.statusText}` }
    const json = asRecord(await res.json())
    const list = (
      Array.isArray(json.models) ? json.models : Array.isArray(json.data) ? json.data : []
    ).map(asRecord)
    const models = list
      .map((m) => String(m.name ?? m.id ?? '').replace(/^models\//, ''))
      .filter(Boolean)
      .sort()
    return { ok: true, models }
  } catch (e) {
    const msg = errorText(e)
    return {
      ok: false,
      error:
        s.provider === 'ollama'
          ? `Ollama does not answer at ${base} (${msg}). Is it installed and running?`
          : msg
    }
  }
}

const short = (v: unknown): string => {
  const t = typeof v === 'string' ? v : JSON.stringify(v)
  return t.length > 160 ? t.slice(0, 157) + '…' : t
}

// A cut conversation must stay valid for the next question: tool calls left without their answers, and a question
// left without any, are dropped
function trimDangling(): void {
  for (let i = turns.length - 1; i >= 0; i--) {
    const t = turns[i]
    if (t.role === 'user') {
      if (i === turns.length - 1) turns.length = i
      return
    }
    if (t.role === 'assistant') {
      const answered = turns.slice(i + 1).filter((x) => x.role === 'tool').length
      if (answered < t.calls.length) turns.length = i
      return
    }
  }
}

export async function sendChat(text: string): Promise<void> {
  const clean = text.trim().slice(0, 8000)
  if (!clean || abort) return
  const s = loadSettings()
  const scopes = new Set(s.scopes)
  const tools = toolsFor(scopes)
  const ctrl = new AbortController()
  abort = ctrl
  emit({ kind: 'busy', busy: true })
  say({ role: 'user', text: clean })
  turns.push({ role: 'user', text: clean })
  try {
    for (let round = 0; round < MAX_ROUNDS; round++) {
      const answer = await ask(s, tools, ctrl.signal)
      turns.push({ role: 'assistant', text: answer.text, calls: answer.calls })
      if (answer.text) say({ role: 'assistant', text: answer.text })
      if (!answer.calls.length) break
      for (const c of answer.calls) {
        if (ctrl.signal.aborted) throw new Error('Stopped')
        let content: string
        let ok = true
        try {
          const result = await runTool(c.name, c.args, { agent: 'Agent panel', scopes })
          content = JSON.stringify(result ?? null)
        } catch (e) {
          ok = false
          content = `Error: ${errorText(e)}`
        }
        // stopped or cleared meanwhile: an answer without its question would break the next one
        if (ctrl.signal.aborted) throw new Error('Stopped')
        if (content.length > MAX_TOOL_TEXT)
          content = content.slice(0, MAX_TOOL_TEXT) + '… (cut: ask for less, e.g. a smaller limit)'
        turns.push({ role: 'tool', id: c.id, name: c.name, content })
        say({ role: 'tool', text: short(content), tool: { name: c.name, args: short(c.args), ok } })
      }
      if (round === MAX_ROUNDS - 1)
        say({ role: 'assistant', text: '(Stopped after many tool calls in a row.)' })
    }
  } catch (e) {
    const msg = errorText(e)
    emit({ kind: 'error', error: ctrl.signal.aborted ? 'Stopped' : msg })
  } finally {
    trimDangling()
    while (turns.length > MAX_TURNS) {
      turns.shift()
      while (turns.length && turns[0].role !== 'user') turns.shift()
    }
    abort = null
    emit({ kind: 'busy', busy: false })
  }
}
