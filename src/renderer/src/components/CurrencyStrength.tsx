import { t } from '../i18n'
import { isOnline } from '../lib/online'
import { usePref } from '../lib/usePref'
import { formatNewsTime, formatPercent } from '../lib/format'
import { colorOf } from '../lib/treemap'
import { MAJORS, crossMove, usdMoves, useFx, type FxPeriod } from '../lib/fxData'
import { FX_SOURCE, pairSymbol } from '../lib/overviewEdition'
import CenterBar from './CenterBar'
import PeriodButtons from './PeriodButtons'
import { useMapOpen } from './TreemapView'

const PERIODS: { id: FxPeriod; label: string; full: number }[] = [
  { id: '1d', label: '1D', full: 1 },
  { id: '1w', label: '1W', full: 2 },
  { id: '1m', label: '1M', full: 4 }
]

interface Props {
  onOpen: (providerId: string, symbol: string) => void
  onMenu: (e: React.MouseEvent, providerId: string, symbol: string) => void
}

// Top of the currencies tab: strength of the 8 majors (average move against the 7 others) and the matrix of the 28
// pairs, row against column, over 1 day, 1 week or 1 month.
function CurrencyStrength({ onOpen, onMenu }: Props): React.JSX.Element {
  const { candles, state } = useFx()
  const [open, setOpen] = useMapOpen()
  const [saved, setPeriod] = usePref<string>('moFxPeriod', '1d')
  const period = PERIODS.find((p) => p.id === saved) ?? PERIODS[0]
  const moves = usdMoves(candles, period.id)
  const known = MAJORS.filter((c) => moves[c] !== undefined)
  const strength = known
    .map((c) => ({
      c,
      v:
        known.filter((d) => d !== c).reduce((s, d) => s + crossMove(moves[c]!, moves[d]!), 0) /
        Math.max(1, known.length - 1)
    }))
    .sort((a, b) => b.v - a.v)
  const span = Math.max(period.full / 4, ...strength.map((s) => Math.abs(s.v)))

  return (
    <div className="hm-wrap">
      <div className="hm-bar">
        <button type="button" className="hm-title" onClick={() => setOpen(!open)}>
          <span>{open ? '▾' : '▸'}</span> {t('fxStrengthTitle')}
        </button>
        {open && <PeriodButtons value={period.id} options={PERIODS} onChange={setPeriod} />}
      </div>
      {open &&
        (strength.length < 2 ? (
          <div className="hm-map fx-empty wl-hint small">
            {state.error ?? t(state.data ? 'fxNoData' : 'loading')}
          </div>
        ) : (
          <>
            <div className="fx-strength">
              {strength.map((s) => (
                <div key={s.c} className="fx-srow" title={t('fxStrengthTip')}>
                  <b>{s.c}</b>
                  <CenterBar value={s.v} span={span} />
                  <span className={'rot-num ' + (s.v >= 0 ? 'up' : 'down')}>
                    {formatPercent(s.v)}
                  </span>
                </div>
              ))}
            </div>
            <div
              className="fx-matrix"
              style={{ gridTemplateColumns: `34px repeat(${strength.length}, 1fr)` }}
            >
              <span />
              {strength.map((s) => (
                <span key={s.c} className="fx-head">
                  {s.c}
                </span>
              ))}
              {strength.flatMap((row) => [
                <span key={`h-${row.c}`} className="fx-head">
                  {row.c}
                </span>,
                ...strength.map((col) => {
                  if (row.c === col.c)
                    return <span key={`${row.c}-${col.c}`} className="fx-cell self" />
                  const v = crossMove(moves[row.c]!, moves[col.c]!)
                  const sym = pairSymbol(row.c, col.c)
                  return (
                    <button
                      type="button"
                      key={`${row.c}-${col.c}`}
                      className="fx-cell"
                      style={{ background: colorOf(v, period.full) }}
                      title={`${row.c}/${col.c} ${period.label}: ${formatPercent(v)}`}
                      onClick={() => onOpen(FX_SOURCE, sym)}
                      onContextMenu={(e) => {
                        e.preventDefault()
                        onMenu(e, FX_SOURCE, sym)
                      }}
                    >
                      {Math.abs(v) >= 10 ? v.toFixed(0) : v.toFixed(1)}
                    </button>
                  )
                })
              ])}
            </div>
            <div className="hm-legend">
              <span>{t('fxMatrixLegend')}</span>
              {[-period.full, 0, period.full].map((m) => (
                <i key={m} style={{ background: colorOf(m, period.full) }}>
                  {m === 0 ? '0' : `${m > 0 ? '+' : '−'}${Math.abs(m)}%`}
                </i>
              ))}
            </div>
            {state.old !== null && (
              <div
                className="cb-src cb-old"
                title={state.error ?? (isOnline() ? undefined : t('offlineNote'))}
              >
                {t('keptOld').replace('{time}', formatNewsTime(state.old))}
              </div>
            )}
          </>
        ))}
    </div>
  )
}

export default CurrencyStrength
