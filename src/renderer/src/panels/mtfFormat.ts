import { t, type TextKey } from '../i18n'
import type { Arrow, Bias, TfRole } from '../../../shared/mtf'

// Small text helpers shared by the multi-timeframe panel and its detailed sections

export const arrowGlyph = (a: Arrow): string => (a === 1 ? '↗' : a === -1 ? '↘' : '→')

export const biasClass = (b: Bias): string => (b === 1 ? 'bull' : b === -1 ? 'bear' : 'neutral')

export const biasKey = (b: Bias): TextKey =>
  b === 1 ? 'mtfBull' : b === -1 ? 'mtfBear' : 'mtfNeutral'

export const fmtPct = (n: number): string =>
  `${n >= 0 ? '+' : '−'}${Math.abs(n).toFixed(Math.abs(n) < 10 ? 2 : 1)}%`

export const ROLE_KEY: Record<TfRole, TextKey> = {
  timing: 'mtfRoleTimingTip',
  direction: 'mtfRoleDirectionTip',
  context: 'mtfRoleContextTip'
}

export const FIB_TYPE_KEY = {
  retracement: 'mtfFibRetr',
  extension: 'mtfFibExt',
  reversal: 'mtfFibRev'
} as const

export const REGIME_KEY = {
  compressed: 'mtfRegimeCompressed',
  normal: 'mtfRegimeNormal',
  elevated: 'mtfRegimeElevated',
  extreme: 'mtfRegimeExtreme'
} as const

export const ADX_KEY = {
  absent: 'mtfAdxAbsent',
  weak: 'mtfAdxWeak',
  bull: 'mtfAdxBull',
  bear: 'mtfAdxBear'
} as const

export function nsKey(s: number): TextKey {
  return s === -2
    ? 'mtfNsDeepOb'
    : s === -1
      ? 'mtfNsOb'
      : s === 1
        ? 'mtfNsOs'
        : s === 2
          ? 'mtfNsDeepOs'
          : 'mtfNsNone'
}

export function divText(kind: 'regular' | 'hidden', bias: number, age: number): string {
  return `${t(kind === 'regular' ? 'mtfDivRegular' : 'mtfDivHidden')} ${t(bias === 1 ? 'mtfBullish' : 'mtfBearish')}, ${age} ${t('mtfBarsAgo')}`
}

export const trendWord = (a: Arrow): TextKey =>
  a === 1 ? 'mtfRising' : a === -1 ? 'mtfFalling' : 'mtfFlat'
