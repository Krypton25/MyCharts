import { t } from '../i18n'
import { isOnline } from '../lib/online'
import { formatNewsTime } from '../lib/format'
import type { KeptState } from '../lib/useKept'

interface Props {
  title: React.ReactNode
  right?: React.ReactNode // on the line of the title
  sub?: React.ReactNode // under it
  state: Pick<KeptState<unknown>, 'data' | 'error' | 'old'>
  missing?: string[] // reasons of the figures that could not be read
  source: string
  className?: string
  children?: React.ReactNode // the rows, once there is data
}

// Tile of figures of the Market overview: title, rows, source, and the time of the figures when they are old
function OverviewCard({
  title,
  right,
  sub,
  state,
  missing = [],
  source,
  className = '',
  children
}: Props): React.JSX.Element {
  return (
    <div className={`cb-tile ${className}`}>
      <div className="cb-head">
        <span className="cb-name">{title}</span>
        {right}
      </div>
      {sub && <div className="cb-sub">{sub}</div>}
      {state.data ? children : <div className="wl-hint small">{state.error ?? t('loading')}</div>}
      {state.old !== null && (
        <div
          className="cb-src cb-old"
          title={state.error ?? (isOnline() ? undefined : t('offlineNote'))}
        >
          {t('keptOld').replace('{time}', formatNewsTime(state.old))}
        </div>
      )}
      {missing.length > 0 && (
        <div className="cb-src" title={missing.join('\n')}>
          {t('valPartial')}
        </div>
      )}
      <div className="cb-src">{source}</div>
    </div>
  )
}

export default OverviewCard
