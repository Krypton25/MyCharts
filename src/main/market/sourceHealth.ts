import { OfflineError } from '../netGate'
import type { SourceHealth } from '../../shared/sourceHealth'
import { errorText } from '../../shared/values'

// Every request of providers/util.getJson reports here, by host. The ₿ panel and the settings show the sources
// that fail several times in a row, with a hint at the cause (moved address, closed service, offline, quota).
const table = new Map<string, SourceHealth>()

function hostOf(url: string): string {
  try {
    return new URL(url).host
  } catch {
    return url.slice(0, 60)
  }
}

export function reportOk(url: string): void {
  const host = hostOf(url)
  const cur = table.get(host)
  table.set(host, { host, lastOk: Date.now(), lastError: cur?.lastError ?? null, failures: 0 })
}

export function reportFailure(url: string, error: unknown, status?: number): void {
  if (error instanceof OfflineError) return // switched off by the user: the source is not broken
  const host = hostOf(url)
  const cur = table.get(host)
  const message = errorText(error)
  table.set(host, {
    host,
    lastOk: cur?.lastOk ?? null,
    lastError: Date.now(),
    error: message.slice(0, 160),
    status,
    failures: (cur?.failures ?? 0) + 1
  })
}

export function sourceHealth(): SourceHealth[] {
  return [...table.values()].sort((a, b) => b.failures - a.failures || a.host.localeCompare(b.host))
}
