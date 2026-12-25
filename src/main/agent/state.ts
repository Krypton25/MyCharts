import { app } from 'electron'
import { createHash, randomBytes, timingSafeEqual } from 'crypto'
import {
  MAX_AGENT_LOG,
  MAX_AGENT_TOKENS,
  MAX_PROPOSALS,
  isAgentScope,
  type AgentCreateRequest,
  type AgentLogEntry,
  type AgentScope,
  type AgentTokenView,
  type ScriptProposal
} from '../../shared/agent'
import { holdScript } from '../indicators/scriptHolds'
import { readJson, writeJson } from '../jsonFile'
import { asRecord } from '../../shared/values'
import { newId } from '../../shared/newId'

// Tokens of the outside agents, the "stop all agents" switch, the log of their writes and the scripts they proposed.
// A token is shown once when made; only its SHA-256 is kept (agent-tokens.json), so the file gives nothing away.

interface StoredToken extends AgentTokenView {
  hash: string // base64 SHA-256 of the token
}

const TOKENS_FILE = 'agent-tokens.json'
const LOG_FILE = 'agent-log.json'
const PROPOSALS_FILE = 'agent-proposals.json'
const MAX_NAME = 40
const MAX_SUMMARY = 300
const MAX_SOURCE = 200_000
const DAY_MS = 86_400_000

const hashOf = (token: string): string => createHash('sha256').update(token).digest('base64')
const clip = (v: unknown, n: number): string => (typeof v === 'string' ? v.trim().slice(0, n) : '')

let tokens: StoredToken[] | null = null
let paused = false
let log: AgentLogEntry[] | null = null
let proposals: ScriptProposal[] | null = null

const listeners = new Set<() => void>()
export function onAgentChange(cb: () => void): () => void {
  listeners.add(cb)
  return () => listeners.delete(cb)
}
const emit = (): void => listeners.forEach((l) => l())

function sanitizeToken(raw: unknown): StoredToken | null {
  const x = asRecord(raw)
  if (typeof x.id !== 'string' || typeof x.hash !== 'string') return null
  const scopes = Array.isArray(x.scopes) ? x.scopes.filter(isAgentScope) : []
  const num = (v: unknown): number | undefined =>
    typeof v === 'number' && Number.isFinite(v) ? v : undefined
  return {
    id: x.id,
    hash: x.hash,
    name: clip(x.name, MAX_NAME) || 'Agent',
    scopes: [...new Set<AgentScope>(['read', ...scopes])],
    ...(typeof x.chartId === 'string' ? { chartId: x.chartId.slice(0, 24) } : {}),
    ...(typeof x.chartLabel === 'string' ? { chartLabel: clip(x.chartLabel, 60) } : {}),
    createdAt: num(x.createdAt) ?? Date.now(),
    ...(num(x.lastUsed) ? { lastUsed: num(x.lastUsed) } : {}),
    ...(num(x.expiresAt) ? { expiresAt: num(x.expiresAt) } : {})
  }
}

function loadTokens(): StoredToken[] {
  if (tokens) return tokens
  const raw = asRecord(readJson(TOKENS_FILE))
  paused = raw.paused === true
  tokens = (Array.isArray(raw.tokens) ? raw.tokens : [])
    .map(sanitizeToken)
    .filter((t): t is StoredToken => t !== null)
  return tokens
}
const saveTokens = (): boolean => writeJson(TOKENS_FILE, { paused, tokens: loadTokens() })

function view(t: StoredToken): AgentTokenView {
  const v: Partial<StoredToken> = { ...t }
  delete v.hash
  return v as AgentTokenView
}

export const listTokens = (): AgentTokenView[] => loadTokens().map(view)

export function createToken(req: AgentCreateRequest): { token: string; view: AgentTokenView } {
  const list = loadTokens()
  if (list.length >= MAX_AGENT_TOKENS) throw new Error(`At most ${MAX_AGENT_TOKENS} agents`)
  const token = 'mca_' + randomBytes(32).toString('hex')
  const days = typeof req.days === 'number' && req.days > 0 ? Math.min(req.days, 3650) : 0
  const scopes = Array.isArray(req.scopes) ? req.scopes.filter(isAgentScope) : []
  const stored: StoredToken = {
    id: newId(),
    hash: hashOf(token),
    name: clip(req.name, MAX_NAME) || 'Agent',
    scopes: [...new Set<AgentScope>(['read', ...scopes])],
    ...(typeof req.chartId === 'string' ? { chartId: req.chartId.slice(0, 24) } : {}),
    ...(req.chartLabel ? { chartLabel: clip(req.chartLabel, 60) } : {}),
    createdAt: Date.now(),
    ...(days ? { expiresAt: Date.now() + days * DAY_MS } : {})
  }
  list.push(stored)
  saveTokens()
  emit()
  return { token, view: view(stored) }
}

export function revokeToken(id: string): void {
  const list = loadTokens()
  tokens = list.filter((t) => t.id !== id)
  saveTokens()
  emit()
}

// The agent a Bearer token belongs to (null: unknown, expired, or every agent is stopped)
export function agentOf(token: string): AgentTokenView | null {
  if (!token.startsWith('mca_')) return null
  const want = Buffer.from(hashOf(token))
  const hit = loadTokens().find((t) => {
    const have = Buffer.from(t.hash)
    return have.length === want.length && timingSafeEqual(have, want)
  })
  if (!hit || paused || (hit.expiresAt !== undefined && hit.expiresAt < Date.now())) return null
  const last = hit.lastUsed ?? 0
  hit.lastUsed = Date.now()
  if (hit.lastUsed - last > 60_000) {
    saveTokens() // at most once a minute per agent
    emit()
  }
  return view(hit)
}

export function isPaused(): boolean {
  loadTokens()
  return paused
}
export function setPaused(value: boolean): void {
  loadTokens()
  paused = value
  saveTokens()
  emit()
}

// ---------- Log of the writes ----------
function loadLog(): AgentLogEntry[] {
  if (log) return log
  const raw = readJson(LOG_FILE)
  log = (Array.isArray(raw) ? raw : [])
    .map(asRecord)
    .filter((e) => typeof e.time === 'number' && typeof e.tool === 'string')
    .map((e) => ({
      time: e.time as number,
      agent: clip(e.agent, MAX_NAME),
      tool: clip(e.tool, 40),
      summary: clip(e.summary, MAX_SUMMARY),
      ok: e.ok !== false
    }))
    .slice(0, MAX_AGENT_LOG)
  return log
}
let logTimer: NodeJS.Timeout | null = null
app.on('will-quit', () => logTimer && writeJson(LOG_FILE, loadLog()))
export function addLog(entry: Omit<AgentLogEntry, 'time'>): void {
  log = [
    { ...entry, summary: entry.summary.slice(0, MAX_SUMMARY), time: Date.now() },
    ...loadLog()
  ].slice(0, MAX_AGENT_LOG)
  logTimer ??= setTimeout(() => {
    logTimer = null
    writeJson(LOG_FILE, loadLog())
  }, 2000)
  emit()
}
export const listLog = (): AgentLogEntry[] => loadLog()
export function clearLog(): void {
  log = []
  writeJson(LOG_FILE, log)
  emit()
}

// ---------- Script proposals ----------
function loadProposals(): ScriptProposal[] {
  if (proposals) return proposals
  const raw = readJson(PROPOSALS_FILE)
  proposals = (Array.isArray(raw) ? raw : [])
    .map(asRecord)
    .filter((p) => typeof p.id === 'string' && typeof p.source === 'string')
    .map((p) => ({
      id: p.id as string,
      name: clip(p.name, 80) || 'Script',
      source: (p.source as string).slice(0, MAX_SOURCE),
      ...(typeof p.note === 'string' ? { note: clip(p.note, 1000) } : {}),
      ...(typeof p.replaces === 'string' ? { replaces: clip(p.replaces, 80) } : {}),
      agent: clip(p.agent, MAX_NAME),
      createdAt: typeof p.createdAt === 'number' ? p.createdAt : Date.now()
    }))
    .slice(0, MAX_PROPOSALS)
  return proposals
}
export const listProposals = (): ScriptProposal[] => loadProposals()

export function addProposal(p: Omit<ScriptProposal, 'id' | 'createdAt'>): ScriptProposal {
  if (p.source.length > MAX_SOURCE) throw new Error('Script too long')
  const made: ScriptProposal = {
    ...p,
    name: p.name.slice(0, 80),
    id: newId(),
    createdAt: Date.now()
  }
  holdScript(p.source)
  proposals = [made, ...loadProposals()].slice(0, MAX_PROPOSALS)
  writeJson(PROPOSALS_FILE, proposals)
  emit()
  return made
}

export function removeProposal(id: string): void {
  proposals = loadProposals().filter((p) => p.id !== id)
  writeJson(PROPOSALS_FILE, proposals)
  emit()
}
