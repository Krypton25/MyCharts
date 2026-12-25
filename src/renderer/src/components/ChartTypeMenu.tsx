import { t, type TextKey } from '../i18n'
import { usePopover } from '../lib/usePopover'
import type { ChartType } from '../lib/chartTheme'
import { CHART_TYPE_DEFS, type ChartTypeDef } from '../lib/chartTypes'

const GROUPS: { id: ChartTypeDef['group']; label: TextKey }[] = [
  { id: 'bars', label: 'ctGroupBars' },
  { id: 'lines', label: 'ctGroupLines' },
  { id: 'areas', label: 'ctGroupAreas' },
  { id: 'other', label: 'ctGroupOther' },
  { id: 'nonTime', label: 'ctGroupNonTime' }
]

const S = {
  fill: 'none',
  stroke: 'currentColor',
  strokeWidth: 1.4,
  strokeLinecap: 'round',
  strokeLinejoin: 'round'
} as const

// Small pictograms (20 x 16)
export function ChartTypeIcon({ id }: { id: ChartType }): React.JSX.Element {
  let body: React.JSX.Element
  switch (id) {
    case 'bars':
      body = <path {...S} d="M5 3v10M3 5h2M5 10h2M12 2v11M10 4h2M12 8h2" />
      break
    case 'candles':
    case 'heikin':
      body = (
        <g {...S}>
          <path d="M5 2v12M13 3v11" />
          <rect x="3" y="5" width="4" height="6" fill="currentColor" />
          <rect x="11" y="6" width="4" height="5" />
        </g>
      )
      break
    case 'hollow':
      body = (
        <g {...S}>
          <path d="M5 2v12M13 3v11" />
          <rect x="3" y="5" width="4" height="6" />
          <rect x="11" y="6" width="4" height="5" fill="currentColor" />
        </g>
      )
      break
    case 'volumeCandles':
      body = (
        <g {...S}>
          <path d="M4 2v12M14 3v11" />
          <rect x="2" y="5" width="4" height="6" fill="currentColor" />
          <rect x="9" y="6" width="9" height="5" fill="currentColor" />
        </g>
      )
      break
    case 'highLow':
      body = <path {...S} strokeWidth={4} d="M5 3v10M12 5v8" />
      break
    case 'line':
      body = <path {...S} d="M2 12l4-5 4 3 7-7" />
      break
    case 'lineMarkers':
      body = (
        <g {...S}>
          <path d="M3 12l4-5 4 3 6-6" />
          <circle cx="3" cy="12" r="1.2" fill="currentColor" />
          <circle cx="7" cy="7" r="1.2" fill="currentColor" />
          <circle cx="11" cy="10" r="1.2" fill="currentColor" />
          <circle cx="17" cy="4" r="1.2" fill="currentColor" />
        </g>
      )
      break
    case 'step':
      body = <path {...S} d="M2 12h4V7h4v3h4V4h3" />
      break
    case 'area':
      body = (
        <g {...S}>
          <path d="M2 13l4-6 4 3 7-6v9z" fill="currentColor" fillOpacity="0.25" />
        </g>
      )
      break
    case 'hlcArea':
      body = (
        <g {...S}>
          <path d="M2 6l5-3 5 2 5-3M2 13l5-3 5 2 5-3" />
          <path d="M2 9l5-3 5 2 5-3" strokeWidth={2} />
        </g>
      )
      break
    case 'columns':
      body = <path {...S} strokeWidth={3} d="M4 14V9M9 14V5M14 14V7" />
      break
    case 'renko':
      body = (
        <g {...S}>
          <rect x="2" y="9" width="4" height="4" fill="currentColor" />
          <rect x="6" y="5" width="4" height="4" fill="currentColor" />
          <rect x="10" y="7" width="4" height="4" />
          <rect x="14" y="3" width="4" height="4" fill="currentColor" />
        </g>
      )
      break
    case 'lineBreak':
      body = (
        <g {...S}>
          <rect x="2" y="8" width="4" height="5" fill="currentColor" />
          <rect x="7" y="4" width="4" height="5" fill="currentColor" />
          <rect x="12" y="6" width="4" height="6" />
        </g>
      )
      break
    case 'kagi':
      body = <path {...S} d="M3 13V6h5v7h4V3h5" />
      break
    case 'pf':
      body = (
        <g {...S}>
          <path d="M3 3l3 3M6 3l-3 3M3 8l3 3M6 8l-3 3" />
          <circle cx="12" cy="9" r="1.8" />
          <circle cx="12" cy="13" r="1.8" />
        </g>
      )
      break
    case 'range':
    default:
      body = (
        <g {...S}>
          <rect x="2" y="4" width="3.5" height="8" />
          <rect x="7" y="6" width="3.5" height="8" fill="currentColor" />
          <rect x="12" y="3" width="3.5" height="8" />
        </g>
      )
  }
  return (
    <svg width="20" height="16" viewBox="0 0 20 16" aria-hidden>
      {body}
    </svg>
  )
}

// Top bar button + menu: chart types grouped by similarity
function ChartTypeMenu({
  value,
  onChange
}: {
  value: ChartType
  onChange: (v: ChartType) => void
}): React.JSX.Element {
  const { open, setOpen, ref, popRef } = usePopover()
  const current = CHART_TYPE_DEFS.find((d) => d.id === value) ?? CHART_TYPE_DEFS[1]

  return (
    <div className="ct-menu" ref={ref}>
      <button
        className="ct-btn"
        title={`${t('chartTypeTip')}: ${current.label}`}
        onClick={() => setOpen(!open)}
      >
        <ChartTypeIcon id={current.id} />
        <span className="ct-caret">▾</span>
      </button>
      {open && (
        <div className="ct-pop" ref={popRef}>
          {GROUPS.map((g) => (
            <div key={g.id}>
              <div className="ct-group">{t(g.label)}</div>
              {CHART_TYPE_DEFS.filter((d) => d.group === g.id).map((d) => (
                <button
                  key={d.id}
                  className={'ct-item' + (d.id === value ? ' on' : '')}
                  onClick={() => {
                    onChange(d.id)
                    setOpen(false)
                  }}
                >
                  <ChartTypeIcon id={d.id} />
                  <span>{d.label}</span>
                </button>
              ))}
            </div>
          ))}
          <div className="ct-note">{t('ctNonTimeNote')}</div>
        </div>
      )}
    </div>
  )
}

export default ChartTypeMenu
