import { createHash } from 'node:crypto'
import { readJson, writeJson } from '../jsonFile'
import { asRecord } from '../../shared/values'
import { mainWindow, sendToWindow } from '../window'
import { listen, handle } from '../rpc'
import { isTrustedCode } from './scriptTrust'
import { runsAsCode } from '../../shared/scriptLanguage'
import type { HeldScript } from '../../shared/indicators'
import { newId } from '../../shared/newId'

// First run of a script an agent wrote. Pine with its version line can only say what the engine translates; any other
// source is a program: it is held here from the moment it is proposed, and its first run, whoever asks for it (chart,
// backtest, screener, alert, other device), waits for a yes in the desktop window. The person's own scripts never are.

const FILE = 'script-holds.json'
const MAX_HELD = 500
const ANSWER_MS = 5 * 60_000

const hashOf = (code: string): string => createHash('sha256').update(code).digest('base64')

let held: Set<string> | null = null
const holds = (): Set<string> => {
  held ??= new Set(
    [asRecord(readJson(FILE)).held].flat().filter((h): h is string => typeof h === 'string')
  )
  return held
}
const save = (): boolean => writeJson(FILE, { held: [...holds()].slice(-MAX_HELD) })

const refused = new Set<string>() // until the app restarts: a Live chart would ask again every few seconds
const waiting = new Map<
  string,
  { ask: HeldScript; done: Promise<boolean>; answer: (ok: boolean) => void }
>()

export function holdScript(code: string): void {
  if (!runsAsCode(code) || isTrustedCode(code)) return
  holds().add(hashOf(code))
  save()
}

// Its first run was not confirmed yet
export const isHeld = (code: string): boolean => holds().size > 0 && holds().has(hashOf(code))

// null: nothing to ask. Otherwise the answer of the person (one question, however many runs wait for it)
export function firstRunAnswer(code: string): Promise<boolean> | null {
  if (holds().size === 0) return null
  const hash = hashOf(code)
  if (!holds().has(hash)) return null
  if (refused.has(hash) || mainWindow() === null) return Promise.resolve(false)
  const known = waiting.get(hash)
  if (known) return known.done
  let answer: (ok: boolean) => void = () => undefined
  const done = new Promise<boolean>((resolve) => {
    const timer = setTimeout(() => answer(false), ANSWER_MS)
    answer = (ok) => {
      clearTimeout(timer)
      waiting.delete(hash)
      resolve(ok)
    }
  })
  waiting.set(hash, { ask: { id: newId(), code }, done, answer })
  sendToWindow('scripts:held', null)
  return done
}

// Window only (never in rpcAllow.ts): another device can neither see the question nor answer it
export function registerScriptHolds(): void {
  handle('scripts:heldList', (): HeldScript[] => [...waiting.values()].map((w) => w.ask))
  listen('scripts:heldAnswer', (_event, reply: { id: string; ok: boolean }) => {
    const hit = [...waiting].find(([, w]) => w.ask.id === reply?.id)
    if (!hit) return
    const [hash, w] = hit
    if (reply.ok === true) {
      holds().delete(hash)
      save()
    } else refused.add(hash)
    w.answer(reply.ok === true)
  })
}
