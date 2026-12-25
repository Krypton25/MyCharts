// Health of the web sources the app reads (one entry per host), for the messages "source unreachable".
export interface SourceHealth {
  host: string
  lastOk: number | null // ms
  lastError: number | null // ms
  error?: string // last error message (short)
  status?: number // last HTTP status of a failure (404 / 410: the address has probably moved)
  failures: number // failures in a row since the last success
}
export const SOURCE_DOWN_AFTER = 3 // failures in a row before a source is reported as down
