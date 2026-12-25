import type { AltSeason } from '../../../shared/onchain'

// The altcoin season index, for useKept (the rotation tile and the crypto panel share it)
export const loadAltSeason = async (): Promise<
  { ok: true; value: AltSeason } | { ok: false; error: string }
> => {
  const value = await window.api.onchain.altSeason()
  return value.ok ? { ok: true, value } : { ok: false, error: value.error ?? '' }
}
