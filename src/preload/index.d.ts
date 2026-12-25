import type { Api } from '../shared/api'

declare global {
  interface Window {
    api: Api // shared/api.ts: the same object over IPC (desktop) or HTTP (browser)
  }
}
