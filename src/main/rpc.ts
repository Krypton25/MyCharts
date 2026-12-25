import { ipcMain, type IpcMainEvent, type IpcMainInvokeEvent } from 'electron'
import { RPC_INVOKE, RPC_SEND } from './server/rpcAllow'
import { checkRemoteCode } from './indicators/scriptTrust'

// Every IPC channel of the window is registered here, so the local server can call the same handlers for a browser
// (POST /api/rpc). Only the channels listed in rpcAllow.ts are reachable that way.

type InvokeHandler = Parameters<typeof ipcMain.handle>[1]
type SendHandler = (event: IpcMainEvent, ...args: never[]) => void
const invokes = new Map<string, InvokeHandler>()
const sends = new Map<string, SendHandler>()

export function handle(channel: string, fn: InvokeHandler): void {
  invokes.set(channel, fn)
  ipcMain.handle(channel, fn)
}
export function listen(channel: string, fn: SendHandler): void {
  sends.set(channel, fn)
  ipcMain.on(channel, fn as Parameters<typeof ipcMain.on>[1])
}

// `reply` stands in for event.sender.send: what a handler sends back to its caller (scan progress) reaches that browser
export async function callRemote(
  channel: string,
  args: unknown[],
  reply: (channel: string, payload: unknown) => void
): Promise<unknown> {
  const sender = { send: reply, isDestroyed: () => false }
  const event = { sender } as unknown as IpcMainInvokeEvent & IpcMainEvent
  if (RPC_SEND.has(channel)) {
    const fn = sends.get(channel)
    if (!fn) throw new Error(`Unknown channel ${channel}`)
    ;(fn as (e: IpcMainEvent, ...a: unknown[]) => void)(event, ...args)
    return null
  }
  const fn = invokes.get(channel)
  if (!RPC_INVOKE.has(channel) || !fn) throw new Error(`Not available remotely: ${channel}`)
  checkRemoteCode(channel, args) // only scripts already on the PC (main/indicators/scriptTrust.ts)
  return await fn(event, ...args)
}

// The AI agents' tools (main/agent/tools.ts) call the same handlers from inside the main process. Never reachable
// from outside as such: each tool checks its own arguments and builds what it writes.
export async function invokeLocal(channel: string, ...args: unknown[]): Promise<unknown> {
  const fn = invokes.get(channel)
  if (!fn) throw new Error(`Unknown channel ${channel}`)
  const sender = { send: () => undefined, isDestroyed: () => false }
  return await fn({ sender } as unknown as IpcMainInvokeEvent, ...args)
}
