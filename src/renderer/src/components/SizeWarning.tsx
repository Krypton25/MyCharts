import { t } from '../i18n'
import type { SizeRisk } from '../../../shared/orderSize'

const show = (v: number): string => v.toLocaleString('en-US', { maximumFractionDigits: 2 })

const textOf = (risk: SizeRisk): string => {
  if (risk.kind === 'own')
    return t('stratSizeOwn')
      .replace('{needed}', show(risk.needed))
      .replace('{capital}', show(risk.capital))
  if (risk.kind === 'short')
    return t('stratSizeShort')
      .replace('{size}', show(risk.size))
      .replace('{advice}', show(risk.advice))
  return t('stratSizeAdds')
    .replace('{n}', String(risk.entries))
    .replace('{size}', show(risk.size))
    .replace('{total}', show(risk.total))
    .replace('{advice}', show(risk.advice))
}

// Strategy tester: the order size can make entries be skipped, cut or partly closed (said before any run, nothing is blocked)
function SizeWarning({ risk }: { risk: SizeRisk | null }): React.JSX.Element | null {
  return risk && <div className="strat-warn">⚠ {textOf(risk)}</div>
}

// Entries a backtest dropped, whatever the size comes from
export function SkippedWarning({
  n,
  tip = t('stratSkippedTip')
}: {
  n: number
  tip?: string
}): React.JSX.Element | null {
  return n > 0 ? (
    <div className="strat-warn" title={tip}>
      ⚠ <b>{t(n === 1 ? 'stratSkippedOne' : 'stratSkipped').replace('{n}', String(n))}</b>
    </div>
  ) : null
}

export default SizeWarning
