import { useMemo } from 'react'
import { t } from '../i18n'
import InfoDot from './InfoDot'
import { rowKeys } from '../lib/rowKeys'
import { usePref } from '../lib/usePref'
import { useSeries } from '../lib/onchainSeries'
import { cycleStarts, cycleTurns } from '../lib/btcRoi'
import { formatter } from '../lib/localeSettings'
import {
  BOTTOM_SIGNALS,
  SIGNAL_SERIES,
  TOP_SIGNALS,
  readSignals,
  type SignalExtras,
  type SignalState
} from '../lib/cycleSignals'
import { onchainMetric } from '../../../shared/onchain'

const IDS = ['btc-price', ...SIGNAL_SERIES]
type Side = 'top' | 'bottom'

interface Props {
  extras: SignalExtras
  openInTab: (providerId: string, symbol: string, chartType?: 'line') => void
}

const text = (s: SignalState): string =>
  s.value === undefined
    ? '—'
    : s.value.toLocaleString('en-US', { maximumFractionDigits: s.signal.digits }) +
      (s.signal.unit ?? '')

const day = (sec: number): string =>
  formatter({ day: 'numeric', month: 'short', year: 'numeric' }, true).format(sec * 1000)

// "Reached now" or "Reached 5 Feb 2026", with the details in the tooltip
function CycleMemory({ state, since }: { state: SignalState; since: number }): React.JSX.Element {
  const { hit, cycle, covered } = state
  const from = day(since)
  if (!cycle) {
    const key = covered ? 'cySigNever' : 'cySigUnknown'
    return (
      <div className="cy-sig-mem" title={t(`${key}Tip`).replace('{from}', from)}>
        {t(key)}
      </div>
    )
  }
  const tip = t('cySigMemTip')
    .replace('{from}', from)
    .replace('{first}', day(cycle.first))
    .replace('{last}', day(cycle.last))
    .replace('{n}', String(cycle.days))
  return (
    <div className="cy-sig-mem on" title={tip}>
      {t(hit ? 'cySigNow' : 'cySigSince').replace('{date}', day(cycle.first))}
    </div>
  )
}

function SignalTile({
  state,
  since,
  openInTab
}: {
  state: SignalState
  since: number
  openInTab: Props['openInTab']
}): React.JSX.Element {
  const { signal, hit, cycle, past, progress } = state
  const def = onchainMetric(signal.id)
  return (
    <div
      className={'cy-sig' + (hit ? ' hit' : cycle ? ' was' : '')}
      title={[def?.about, def && t('cySigOpen')].filter(Boolean).join('\n')}
      onDoubleClick={() => def && openInTab('onchain', signal.id, 'line')}
      {...(def ? rowKeys(() => openInTab('onchain', signal.id, 'line')) : {})}
    >
      <div className="cy-sig-head">
        <span>{signal.label}</span>
        <b>{text(state)}</b>
      </div>
      <div className="cy-sig-bar">
        <i style={{ width: `${progress * 100}%` }} />
      </div>
      <div className="oc-label">{signal.rule}</div>
      {Number.isFinite(since) && state.value !== undefined && (
        <CycleMemory state={state} since={since} />
      )}
      {past.length > 0 && (
        <div className="cy-sig-past">
          {past.map((p) => (
            <span
              key={p.year}
              className={p.hit ? 'on' : ''}
              title={t(p.hit ? 'cySigPastHit' : 'cySigPastMiss').replace('{year}', String(p.year))}
            >
              {p.year}
            </span>
          ))}
        </div>
      )}
    </div>
  )
}

function SignalGroup({
  side,
  states,
  since,
  open,
  onToggle,
  openInTab
}: {
  side: Side
  states: SignalState[]
  since: number
  open: boolean
  onToggle: () => void
  openInTab: Props['openInTab']
}): React.JSX.Element {
  const known = states.filter((s) => s.value !== undefined)
  const hits = known.filter((s) => s.hit).length
  const inCycle = known.filter((s) => s.hit || s.cycle).length
  const progress = known.reduce((a, s) => a + s.progress, 0) / Math.max(1, known.length)
  const sorted = states.toSorted(
    (a, b) =>
      Number(b.value !== undefined) - Number(a.value !== undefined) ||
      Number(b.hit) - Number(a.hit) ||
      Number(!!b.cycle) - Number(!!a.cycle) ||
      b.progress - a.progress
  )
  return (
    <div className={`oc-detail cy-sigs ${side}`}>
      <div className="oc-detail-head">
        <b>{t(side === 'top' ? 'cySigTop' : 'cySigBottom')}</b>
        <InfoDot
          text={[t(side === 'top' ? 'cySigTopInfo' : 'cySigBottomInfo'), t('cySigInfo')]}
          align="right"
        />
        <button className="pill cy-sig-toggle" onClick={onToggle}>
          {t(open ? 'cySigHide' : 'cySigShow')}
        </button>
      </div>
      <div className="cy-sig-count">
        <b>{hits}</b>
        <span>{t('cySigHit')}</span>
        {Number.isFinite(since) && (
          <>
            <b className="was">{inCycle}</b>
            <span title={t('cySigCycleTip').replace('{from}', day(since))}>
              {t('cySigCycle').replace('{n}', String(known.length))}
            </span>
          </>
        )}
        <div className="cy-sig-bar">
          <i style={{ width: `${progress * 100}%` }} />
        </div>
        <span title={t('cySigProgressTip')}>{Math.round(progress * 100)}%</span>
      </div>
      {known.length < states.length && (
        <div className="oc-label">
          {t('cySigMissing').replace('{n}', String(states.length - known.length))}
        </div>
      )}
      {open && (
        <div className="cy-sig-grid">
          {sorted.map((s) => (
            <SignalTile key={s.signal.id} state={s} since={since} openInTab={openInTab} />
          ))}
        </div>
      )}
    </div>
  )
}

// How many of the classic top and bottom indicators have reached their threshold, one tile each
function CycleSignals({ extras, openInTab }: Props): React.JSX.Element {
  const all = useSeries(IDS)
  const [closed, setClosed] = usePref<Partial<Record<Side, boolean>>>('ocSignalsClosed', {})
  const states = useMemo(() => {
    const price = all['btc-price']?.data?.points ?? []
    const { tops, bottoms } = cycleTurns(price)
    const start = cycleStarts(price)
    // Infinity while the price is not there: no memory rather than the whole history
    const since = { top: start.bottom?.t ?? Infinity, bottom: start.top?.t ?? Infinity }
    const points = (id: string): { t: number; v: number }[] | undefined => all[id]?.data?.points
    return {
      since,
      top: readSignals(TOP_SIGNALS, points, extras, tops, since.top, 365, 30),
      bottom: readSignals(BOTTOM_SIGNALS, points, extras, bottoms, since.bottom, 180, 90)
    }
  }, [all, extras])
  return (
    <>
      {(['bottom', 'top'] as const).map((side) => (
        <SignalGroup
          key={side}
          side={side}
          states={states[side]}
          since={states.since[side]}
          open={!closed[side]}
          onToggle={() => setClosed({ ...closed, [side]: !closed[side] })}
          openInTab={openInTab}
        />
      ))}
    </>
  )
}

export default CycleSignals
