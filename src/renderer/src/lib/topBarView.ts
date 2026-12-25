import { usePref } from './usePref'

// Top bar: the buttons that have an icon show it alone (compact) or with their name (full). A phone is always compact.
export type TopBarView = 'compact' | 'full'

export function useTopBarView(): [TopBarView, (next: TopBarView) => void] {
  const [raw, setRaw] = usePref<unknown>('topBarView', 'compact')
  return [raw === 'full' ? 'full' : 'compact', setRaw]
}
