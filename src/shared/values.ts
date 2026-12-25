// Reading values nobody vouches for: the answer of a source, a file, a message of another device, a caught error.

// (an error of a script comes from another realm: `instanceof Error` is false for it)
export const errorText = (e: unknown): string =>
  String((e as { message?: unknown } | null | undefined)?.message ?? e)

export const asRecord = (v: unknown): Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v) ? (v as Record<string, unknown>) : {}

export const asArray = (v: unknown): unknown[] => (Array.isArray(v) ? v : [])

// A finite number, written as one or as a text (many sources quote their figures); null otherwise
export const asNumber = (v: unknown): number | null => {
  const n = typeof v === 'string' && v.trim() !== '' ? Number(v) : v
  return typeof n === 'number' && Number.isFinite(n) ? n : null
}

// What a handler answers: its result, or why it failed
export async function attempt<T extends object>(
  fn: () => T | Promise<T>
): Promise<({ ok: true } & T) | { ok: false; error: string }> {
  try {
    return { ok: true, ...(await fn()) }
  } catch (e) {
    return { ok: false, error: errorText(e) }
  }
}
