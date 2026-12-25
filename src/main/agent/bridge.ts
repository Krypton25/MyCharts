import { ipcMain } from 'electron'
import { mainWindow } from '../window'
import type { AgentUiAction, AgentUiReply, AgentUiRequest } from '../../shared/agent'
import { newId } from '../../shared/newId'

// The charts live in the desktop window (React state): an agent that reads or changes them asks the window, which
// runs the same functions as its own buttons (renderer lib/agentBridge.ts) and answers on agent:uiReply.

const TIMEOUT_MS = 15_000
const pending = new Map<string, { ok: (v: unknown) => void; fail: (e: Error) => void }>()
let registered = false

function register(): void {
  if (registered) return
  registered = true
  ipcMain.on('agent:uiReply', (_e, reply: AgentUiReply) => {
    const p = pending.get(reply?.id)
    if (!p) return
    pending.delete(reply.id)
    if (reply.ok) p.ok(reply.result)
    else p.fail(new Error(reply.error || 'The window refused'))
  })
}

export function askWindow(
  action: AgentUiAction,
  args: Record<string, unknown> = {}
): Promise<unknown> {
  register()
  const target = mainWindow()
  if (!target) return Promise.reject(new Error('The MyCharts window is not open'))
  const req: AgentUiRequest = { id: newId(), action, args }
  return new Promise((ok, fail) => {
    const timer = setTimeout(() => {
      pending.delete(req.id)
      fail(new Error('The MyCharts window did not answer (still loading?)'))
    }, TIMEOUT_MS)
    pending.set(req.id, {
      ok: (v) => {
        clearTimeout(timer)
        ok(v)
      },
      fail: (e) => {
        clearTimeout(timer)
        fail(e)
      }
    })
    target.webContents.send('agent:uiRequest', req)
  })
}
