import { t } from '../i18n'
import { formatPercent } from '../lib/format'
import InfoDot from './InfoDot'

interface Props extends Omit<React.HTMLAttributes<HTMLDivElement>, 'title'> {
  name: string
  info: string | string[]
  value: string // the last one; '' = not known yet
  change?: { pct: number; over: string; tip?: string; digits?: number } | null // tiles only
  zone?: string // where the value stands (tiles only)
  tiles: boolean // the value forward; else a wide curve
  onOpen: () => void // on the chart
  onTab: () => void // in a tab of its own
}

// Card of a series of the crypto panel: name, last value, its curve (children); dragged onto a chart
function SeriesCard({
  name,
  info,
  value,
  change,
  zone,
  tiles,
  onOpen,
  onTab,
  className = '',
  children,
  ...box
}: Props): React.JSX.Element {
  return (
    <div
      {...box}
      className={`oc-card ${tiles ? 'oc-tilecard ' : ''}${className}`}
      draggable
      onDoubleClick={onTab}
      title={t('ocOpenTip')}
    >
      <div className="oc-card-head">
        <span className="oc-card-name">{name}</span>
        <InfoDot text={info} align="right" />
        {!tiles && <span className="oc-card-value">{value}</span>}
        <button
          className="pill oc-tile-open"
          onClick={(e) => {
            e.stopPropagation()
            onOpen()
          }}
        >
          {t('ocOpen')}
        </button>
      </div>
      {tiles && (
        <div className="oc-big">
          <b>{value || '—'}</b>
          {change && (
            <span className={change.pct >= 0 ? 'up' : 'down'} title={change.tip}>
              {formatPercent(change.pct, change.digits ?? 1)} <i>{change.over}</i>
            </span>
          )}
          {zone && <span className="oc-zone">{zone}</span>}
        </div>
      )}
      {children}
    </div>
  )
}

export default SeriesCard
