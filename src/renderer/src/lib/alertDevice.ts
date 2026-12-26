import { asRecord } from '../../../shared/values'
import { usePref } from './usePref'

// What an alert does on this device. In a browser both keys are its own (shared/sync.ts): a phone can stay silent while
// the PC rings, or the reverse. The desktop window has only the volume: it always shows the banner.
export interface AlertDevice {
  sound: boolean
  vibrate: boolean
  banner: boolean
}
const DEFAULTS: AlertDevice = { sound: true, vibrate: false, banner: true }

const clean = (raw: unknown): AlertDevice => {
  const saved = asRecord(raw)
  const flag = (key: keyof AlertDevice): boolean => {
    const v = saved[key]
    return typeof v === 'boolean' ? v : DEFAULTS[key]
  }
  return { sound: flag('sound'), vibrate: flag('vibrate'), banner: flag('banner') }
}

export function useAlertDevice(): [AlertDevice, (patch: Partial<AlertDevice>) => void] {
  const [raw, setRaw] = usePref<unknown>('alertDevice', null)
  const device = window.api.remote ? clean(raw) : DEFAULTS
  return [device, (patch) => setRaw({ ...device, ...patch })]
}

// iPhones have no vibration for web pages
export const canVibrate = (): boolean => typeof navigator.vibrate === 'function'
export const vibrate = (): void => {
  if (canVibrate()) navigator.vibrate([200, 100, 200])
}
