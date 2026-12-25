import { contextBridge, ipcRenderer } from 'electron'
import { createApi } from '../shared/api'

ipcRenderer.setMaxListeners(100) // one per chart of a grid of sixteen and per panel: not a leak

// window.api over IPC, the only thing the page gets. The object itself is shared with the web client (shared/api.ts):
// only the transport differs.
contextBridge.exposeInMainWorld(
  'api',
  createApi({
    invoke: (channel, ...args) => ipcRenderer.invoke(channel, ...args),
    send: (channel, ...args) => ipcRenderer.send(channel, ...args),
    on: (channel, cb) => {
      const handler = (_: unknown, payload: unknown): void => cb(payload)
      ipcRenderer.on(channel, handler)
      return () => ipcRenderer.removeListener(channel, handler)
    },
    remote: false
  })
)
