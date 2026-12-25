import { AsyncLocalStorage } from 'node:async_hooks'
import { attempt as plainAttempt } from '../shared/values'

// When a source does not answer, the modules give their last copy rather than nothing. They say so here, and the answer
// of the request that needed it carries the time of the copy (`oldAt`): the tiles show "as of ...".
const asked = new AsyncLocalStorage<{ at?: number }>()

// The figures given to the request being answered are a copy made at `at` (ms), its source did not answer since
export function servedOld(at: number): void {
  const request = asked.getStore()
  if (request) request.at = Math.min(request.at ?? at, at)
}

// Runs `fn` and tells the time of the oldest copy it used, if any
export async function withCopyAge<T>(
  fn: () => Promise<T>
): Promise<{ value: T; oldAt: number | undefined }> {
  const request: { at?: number } = {}
  const value = await asked.run(request, fn)
  if (request.at !== undefined) servedOld(request.at) // for the request around this one
  return { value, oldAt: request.at }
}

export async function dated<T extends { ok: boolean }>(
  fn: () => Promise<T>
): Promise<T & { oldAt?: number }> {
  const { value, oldAt } = await withCopyAge(fn)
  return value.ok && oldAt !== undefined ? { ...value, oldAt } : value
}

export const attempt = <T extends object>(
  fn: () => T | Promise<T>
): Promise<(({ ok: true } & T) | { ok: false; error: string }) & { oldAt?: number }> =>
  dated(() => plainAttempt(fn))
