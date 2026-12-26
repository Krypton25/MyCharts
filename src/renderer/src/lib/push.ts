import { useCallback, useEffect, useState } from 'react'
import { errorText } from '../../../shared/values'

// Notifications of this browser with the page closed (service worker: renderer/public/sw.js; sender: main/push/push.ts).
// Browsers only offer them on an https address, and on the PC itself.

export type PushStatus = 'loading' | 'insecure' | 'home' | 'missing' | 'denied' | 'off' | 'on'

const WORKER = '/sw.js'

// iPhone: only for a page opened from the home screen
const isIphone = (): boolean => /iPhone|iPad/.test(navigator.userAgent)

const supported = (): PushStatus | null => {
  if (!window.isSecureContext) return 'insecure'
  if (!('serviceWorker' in navigator) || !('PushManager' in window) || !('Notification' in window))
    return isIphone() ? 'home' : 'missing'
  return Notification.permission === 'denied' ? 'denied' : null
}

const current = async (): Promise<PushSubscription | null> =>
  (await (await navigator.serviceWorker.getRegistration(WORKER))?.pushManager.getSubscription()) ??
  null

// "Firefox, Android": enough to tell the devices apart in the list of the PC
function deviceName(): string {
  const ua = navigator.userAgent
  const find = (names: [RegExp, string][], other: string): string =>
    names.find(([re]) => re.test(ua))?.[1] ?? other
  const browser = find(
    [
      [/Firefox|FxiOS/, 'Firefox'],
      [/Edg/, 'Edge'],
      [/SamsungBrowser/, 'Samsung Internet'],
      [/Chrome|CriOS/, 'Chrome'],
      [/Safari/, 'Safari']
    ],
    'Browser'
  )
  const system = find(
    [
      [/Android/, 'Android'],
      [/iPhone|iPad/, 'iOS'],
      [/Windows/, 'Windows'],
      [/Mac/, 'macOS']
    ],
    'Linux'
  )
  return `${browser}, ${system}`
}

async function subscribe(): Promise<PushStatus> {
  // asked first: the browser only listens right after the tap
  if ((await Notification.requestPermission()) !== 'granted')
    return Notification.permission === 'denied' ? 'denied' : 'off'
  await navigator.serviceWorker.register(WORKER)
  const { pushManager } = await navigator.serviceWorker.ready
  await (await pushManager.getSubscription())?.unsubscribe() // made with the keys of before
  const { key } = await window.api.push.state(null)
  const sub = await pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: key })
  const { endpoint, keys } = sub.toJSON()
  await window.api.push.subscribe(
    { endpoint: endpoint ?? '', p256dh: keys?.p256dh ?? '', auth: keys?.auth ?? '' },
    deviceName()
  )
  return 'on'
}

async function unsubscribe(): Promise<PushStatus> {
  const sub = await current()
  if (sub) {
    await window.api.push.unsubscribe(sub.endpoint)
    await sub.unsubscribe()
  }
  return 'off'
}

export function usePush(): {
  status: PushStatus
  busy: boolean
  error: string | null
  https: string | null // where to go when this address does not allow them
  toggle: () => void
  test: () => Promise<boolean>
} {
  const [status, setStatus] = useState<PushStatus>('loading')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [https, setHttps] = useState<string | null>(null)

  useEffect(() => {
    let left = false
    const read = async (): Promise<PushStatus> => {
      const no = supported()
      if (no === 'insecure')
        void window.api.push
          .state(null)
          .then((s) => !left && setHttps(s.https ?? null))
          .catch(() => undefined)
      if (no) return no
      const sub = await current()
      // removed on the PC, or a new token: the PC no longer writes to this device
      return sub && (await window.api.push.state(sub.endpoint)).known ? 'on' : 'off'
    }
    void read()
      .catch((): PushStatus => 'off')
      .then((s) => !left && setStatus(s))
    return () => {
      left = true
    }
  }, [])

  const run = useCallback(async (job: () => Promise<PushStatus | null>): Promise<boolean> => {
    setBusy(true)
    setError(null)
    try {
      const next = await job()
      if (next) setStatus(next)
      return true
    } catch (e) {
      setError(errorText(e))
      return false
    } finally {
      setBusy(false)
    }
  }, [])

  return {
    status,
    busy,
    error,
    https,
    toggle: () => void run(status === 'on' ? unsubscribe : subscribe),
    test: () =>
      run(async () => {
        await window.api.push.test((await current())?.endpoint ?? '')
        return null
      })
  }
}
