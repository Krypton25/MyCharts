import { ALL_TIMEFRAMES, timeframeSeconds } from './timeframes'
import { customSeconds } from '../../../shared/timeframes'
import type { Timeframe } from '../../../shared/types'

// Timeframes reached with the keys 1 to 9 then 0 (the tenth), always from the shortest to the longest (a timeframe added takes its
// place in that order and the next ones move up a number); chosen in the menu of the timeframe bar (pref tfQuickKeys)
export const TF_QUICK_KEYS = 'tfQuickKeys'
export const MAX_QUICK_KEYS = 10
// The digit of the timeframe at this place, and the place of a digit
export const digitAt = (index: number): string => String((index + 1) % 10)
export const indexOfDigit = (digit: string): number => (Number(digit) + 9) % 10
export const DEFAULT_QUICK_KEYS: Timeframe[] = ['1m', '5m', '15m', '1h', '4h', '1d', '1w', '1M']

export const cleanQuickKeys = (raw: unknown): Timeframe[] =>
  Array.isArray(raw)
    ? [
        ...new Set(
          raw.filter(
            (x): x is Timeframe =>
              typeof x === 'string' &&
              (ALL_TIMEFRAMES.includes(x as Timeframe) || customSeconds(x) !== null)
          )
        )
      ]
        .sort((a, b) => timeframeSeconds(a) - timeframeSeconds(b))
        .slice(0, MAX_QUICK_KEYS)
    : DEFAULT_QUICK_KEYS
