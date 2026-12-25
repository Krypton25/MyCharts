import { t, type TextKey } from '../i18n'
import type { StrategyReport } from '../../../shared/strategy'

// Tooltips of Sharpe and Sortino in the strategy tester. Both engines (PineTS, main/strategy/ruleBroker.ts) compute them the
// same way: monthly returns of the equity, risk-free rate 2 % a year (÷ 12), deviation over all the months, NOT
// annualised. The usual marks (1 good, 2 very good, 3 excellent; Sortino read on a similar scale, often from 2) are
// for yearly figures, so they are divided by √12 here: 0.29, 0.58, 0.87. √12 is itself an approximation: it assumes
// months independent of each other (Lo 2002, "The Statistics of Sharpe Ratios").

const YEAR = Math.sqrt(12)
const MONTH_SEC = (365.25 / 12) * 86400
const Z95 = 1.96

const BANDS: readonly { from: number; key: TextKey }[] = [
  { from: 3, key: 'ratioExceptional' },
  { from: 2, key: 'ratioVeryGood' },
  { from: 1, key: 'ratioGood' },
  { from: 0, key: 'ratioWeak' },
  { from: -Infinity, key: 'ratioNegative' }
]

const fixed = (v: number): string => v.toFixed(2)

// "0.35 (about 1.21 a year): good, ..." about the value shown
const reading = (v: number): string =>
  t('ratioReading')
    .replace('{v}', fixed(v))
    .replace('{y}', fixed(v * YEAR))
    .replace('{word}', t((BANDS.find((b) => v * YEAR >= b.from) ?? BANDS[BANDS.length - 1]).key))

// 95 % interval of a monthly Sharpe over n months, returns independent (Lo 2002): ± 1.96 × √((1 + S² / 2) / n)
const margin = (v: number, months: number): string => {
  const half = Z95 * Math.sqrt((1 + (v * v) / 2) / months)
  return t('ratioMargin')
    .replace('{n}', String(months))
    .replace('{a}', fixed(v - half))
    .replace('{b}', fixed(v + half))
}

export function ratioTip(
  kind: 'sharpe' | 'sortino',
  value: number | null,
  report: StrategyReport
): string {
  const months = Math.max(2, Math.round((report.to - report.from) / MONTH_SEC))
  return [
    t(kind === 'sharpe' ? 'stratSharpeTip' : 'stratSortinoTip'),
    ...(value === null
      ? []
      : [reading(value), ...(kind === 'sharpe' ? [margin(value, months)] : [])]),
    t(kind === 'sharpe' ? 'stratSharpeRanges' : 'stratSortinoRanges'),
    t('ratioLimits').replace('{n}', String(report.trades.length))
  ].join('\n\n')
}
