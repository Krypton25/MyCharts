import { useCallback, useEffect, useMemo, useRef, useState } from 'react'

const KEY = 'volumeSettings' // the first chart; the others add ":<n>"
export const volumePrefKey = (cell: string): string => (cell ? `${KEY}:${cell}` : KEY)

export interface VolumeSettings {
  visible: boolean
  removed: boolean // taken off the chart (the Indicators dialog puts it back)
  maOn: boolean // moving average of the volume
  maLength: number
  maColor: string
}

export const DEFAULT_VOLUME: VolumeSettings = {
  visible: true,
  removed: false,
  maOn: true,
  maLength: 20,
  maColor: '#ff9800'
}

export interface VolumeApi {
  settings: VolumeSettings
  update: (patch: Partial<VolumeSettings>) => void
}

function sanitize(raw: unknown): VolumeSettings {
  const x = (typeof raw === 'object' && raw !== null ? raw : {}) as Record<string, unknown>
  const len =
    typeof x.maLength === 'number' && Number.isFinite(x.maLength)
      ? Math.round(x.maLength)
      : DEFAULT_VOLUME.maLength
  return {
    visible: typeof x.visible === 'boolean' ? x.visible : DEFAULT_VOLUME.visible,
    removed: x.removed === true,
    maOn: typeof x.maOn === 'boolean' ? x.maOn : DEFAULT_VOLUME.maOn,
    maLength: Math.max(1, Math.min(500, len)),
    maColor:
      typeof x.maColor === 'string' && /^#[0-9a-fA-F]{6}$/.test(x.maColor)
        ? x.maColor
        : DEFAULT_VOLUME.maColor
  }
}

// Volume display of the profile: shown or not, and its moving average (SMA 20 by default)
export function useVolumeSettings(
  profileId: string | null,
  ready: boolean,
  cell = '',
  reloadKey = 0
): VolumeApi {
  const prefKey = volumePrefKey(cell)
  const [settings, setSettings] = useState<VolumeSettings>(DEFAULT_VOLUME)
  const loadedRef = useRef(false)
  const latestRef = useRef(DEFAULT_VOLUME)

  useEffect(() => {
    if (!ready) return
    let cancelled = false
    loadedRef.current = false
    window.api.prefs.get().then((res) => {
      if (cancelled || !res.ok) return
      latestRef.current = sanitize(res.prefs[prefKey])
      setSettings(latestRef.current)
      loadedRef.current = true
    })
    return () => {
      cancelled = true
    }
  }, [ready, profileId, prefKey, reloadKey])

  const update = useCallback(
    (patch: Partial<VolumeSettings>): void => {
      const next = sanitize({ ...latestRef.current, ...patch })
      latestRef.current = next
      setSettings(next)
      if (loadedRef.current) void window.api.prefs.set({ key: prefKey, value: next })
    },
    [prefKey]
  )

  return useMemo(() => ({ settings, update }), [settings, update])
}
