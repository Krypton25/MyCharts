import type { EtfFlows } from '../../../shared/onchain'
import { t } from '../i18n'
import { usdShort } from '../lib/format'
import DailyBars from './DailyBars'

const signed = (v: number): React.JSX.Element => (
  <b className={v < 0 ? 'down' : 'up'}>
    {v > 0 ? '+' : ''}
    {usdShort(v)}
  </b>
)

// US spot bitcoin ETF net flows: one bar a trading day over the last 60 days, green in, red out
function EtfFlowsChart({ data }: { data: EtfFlows }): React.JSX.Element {
  if (!data.ok && data.days.length === 0)
    return <div className="wl-hint small">{t('etfError').replace('{e}', data.error ?? '')}</div>
  const sum = data.days.reduce((a, d) => a + d.flow, 0)
  return (
    <DailyBars
      days={data.days.map((d) => ({ ...d, up: Math.max(0, d.flow), down: Math.max(0, -d.flow) }))}
      height={90}
      head={(d) => (
        <>
          {d.date} {signed(d.flow)}
        </>
      )}
      total={
        <>
          {t('etf60d')} {signed(sum)}
        </>
      }
      foot={
        <>
          {data.cumulative !== undefined && (
            <span>
              {t('etfCumulative')} <b>{usdShort(data.cumulative)}</b>
            </span>
          )}
          {data.netAssets !== undefined && (
            <span>
              {t('etfNetAssets')} <b>{usdShort(data.netAssets)}</b>
            </span>
          )}
        </>
      }
      attribution={data.attribution}
      stale={data.error !== undefined}
    />
  )
}

export default EtfFlowsChart
