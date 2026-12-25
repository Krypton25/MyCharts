import type { LiqDaily } from '../../../shared/onchain'
import { t } from '../i18n'
import { usdShort } from '../lib/format'
import DailyBars from './DailyBars'
import KeyBanner from './KeyBanner'

const pair = (shorts: number, longs: number): React.JSX.Element => (
  <>
    <b className="up">{usdShort(shorts)}</b> / <b className="down">{usdShort(longs)}</b>
  </>
)

// Bitcoin liquidations, a pair of bars a day over the last 60 days: shorts wiped out go up in green (forced buying),
// longs wiped out go down in red (forced selling)
function LiqDailyChart({ data }: { data: LiqDaily }): React.JSX.Element {
  const days = data.days.slice(-60)
  if (!data.ok && days.length === 0)
    return data.needsKey ? (
      <KeyBanner feature="liquidations" />
    ) : (
      <div className="wl-hint small">{t('liqError').replace('{e}', data.error ?? '')}</div>
    )
  const sum = (side: 'long' | 'short'): number => days.reduce((a, d) => a + d[side], 0)
  return (
    <DailyBars
      days={days.map((d) => ({ ...d, up: d.short, down: d.long }))}
      height={100}
      head={(d) => (
        <>
          {d.date} {pair(d.short, d.long)}
        </>
      )}
      total={
        <>
          {t('liq60d')} {pair(sum('short'), sum('long'))}
        </>
      }
      foot={
        <>
          <span title={t('liqLegendTip')}>
            <b className="up">▲ {t('liqShorts')}</b> · <b className="down">▼ {t('liqLongs')}</b>
          </span>
          {data.markets !== undefined && (
            <span>{t('liqMarkets').replace('{n}', String(data.markets))}</span>
          )}
        </>
      }
      attribution={data.attribution}
      stale={data.error !== undefined}
    />
  )
}

export default LiqDailyChart
