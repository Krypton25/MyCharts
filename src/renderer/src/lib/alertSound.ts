// Short two-tone beep made with the Web Audio API (no sound file to ship).
import { usePref } from './usePref'

let ctx: AudioContext | null = null

export const DEFAULT_VOLUME = 50 // %

const cleanVolume = (raw: unknown): number =>
  typeof raw === 'number' && Number.isFinite(raw)
    ? Math.round(Math.min(100, Math.max(0, raw)))
    : DEFAULT_VOLUME

// Volume of the alert sound, kept in the profile
export function useAlertVolume(): [number, (v: number) => void] {
  const [raw, setRaw] = usePref<unknown>('alertVolume', DEFAULT_VOLUME)
  return [cleanVolume(raw), setRaw]
}

// Phones only let a page play sounds from an audio context started by a tap: called on the first one (web client), or
// the first alert stayed silent. Safari suspends the context again in the background, hence every tap, not only the first.
export function unlockAlertSound(): void {
  ctx = ctx ?? new AudioContext()
  if (ctx.state !== 'running') void ctx.resume().catch(() => undefined)
}

export function playAlertSound(volume: number): void {
  if (volume <= 0) return
  const peak = (volume / 100) ** 2 // the ear hears ratios: a square makes the slider feel even
  try {
    ctx = ctx ?? new AudioContext()
    if (ctx.state !== 'running') void ctx.resume()
    const now = ctx.currentTime
    for (const [i, freq] of [880, 1175].entries()) {
      const osc = ctx.createOscillator()
      const gain = ctx.createGain()
      osc.type = 'sine'
      osc.frequency.value = freq
      const start = now + i * 0.18
      gain.gain.setValueAtTime(0.0001, start)
      gain.gain.exponentialRampToValueAtTime(Math.max(peak, 0.0002), start + 0.02)
      gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.16)
      osc.connect(gain).connect(ctx.destination)
      osc.start(start)
      osc.stop(start + 0.18)
    }
  } catch (e) {
    console.error('Alert sound failed:', e)
  }
}
