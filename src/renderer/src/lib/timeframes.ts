import type { Timeframe } from '../../../shared/types'
import { customLabel, customSeconds } from '../../../shared/timeframes'
import type { TextKey } from '../i18n'

export interface TimeframeOption {
  value: Timeframe
  label: string
}

export interface TimeframeGroup {
  labelKey: TextKey
  items: TimeframeOption[]
}

export const TIMEFRAME_GROUPS: TimeframeGroup[] = [
  {
    labelKey: 'groupMinutes',
    items: [
      { value: '1m', label: '1m' },
      { value: '2m', label: '2m' },
      { value: '3m', label: '3m' },
      { value: '5m', label: '5m' },
      { value: '15m', label: '15m' },
      { value: '30m', label: '30m' }
    ]
  },
  {
    labelKey: 'groupHours',
    items: [
      { value: '1h', label: '1h' },
      { value: '2h', label: '2h' },
      { value: '4h', label: '4h' },
      { value: '6h', label: '6h' },
      { value: '12h', label: '12h' }
    ]
  },
  {
    labelKey: 'groupDays',
    items: [
      { value: '1d', label: 'D' },
      { value: '1w', label: 'W' },
      { value: '1M', label: 'M' },
      { value: '3M', label: '3M' },
      { value: '6M', label: '6M' },
      { value: '1Y', label: 'Y' }
    ]
  }
]

export function isIntraday(tf: Timeframe): boolean {
  const sec = customSeconds(tf) // null: weeks, months, years
  return sec !== null && sec < 86400
}

export function timeframeLabel(tf: Timeframe): string {
  for (const g of TIMEFRAME_GROUPS) {
    const item = g.items.find((i) => i.value === tf)
    if (item) return item.label
  }
  return customLabel(tf)
}

export { timeframeSeconds } from '../../../shared/timeframes'

export const ALL_TIMEFRAMES: Timeframe[] = TIMEFRAME_GROUPS.flatMap((g) =>
  g.items.map((i) => i.value)
)
