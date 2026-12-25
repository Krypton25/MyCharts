import { useMemo } from 'react'
import { t } from '../i18n'
import { formatExpiry, num, timeLeft } from '../lib/format'
import InfoDot from '../components/InfoDot'
import type { OptionsStats } from '../lib/useOptionsStats'
import {
  expectedMove,
  gexSplit,
  putCallRatio,
  riskReversal25,
  secondsToExpiry
} from '../../../shared/optionStats'

// -$1.6B, +$420M
const money = (v: number): string => {
  const a = Math.abs(v)
  const [div, unit] = a >= 1e9 ? [1e9, 'B'] : a >= 1e6 ? [1e6, 'M'] : [1e3, 'K']
  return `${v < 0 ? '-' : '+'}$${num(a / div, 1)}${unit}`
}

function Tile({
  label,
  value,
  note,
  tip,
  tone
}: {
  label: string
  value: string
  note: string
  tip: string
  tone?: 'up' | 'down'
}): React.JSX.Element {
  return (
    <div className="opt-tile" title={tip}>
      <div className="opt-tile-label">{label}</div>
      <div className={'opt-tile-value' + (tone ? ` ${tone}` : '')}>{value}</div>
      <div className="opt-tile-note">{note}</div>
    </div>
  )
}

// Expected move of the nearest expiry, then the tiles: dealer regime, P/C ratio, 25Δ risk reversal, top GEX node,
// net GEX above / below spot. Every figure comes from the chains as Equities gives them.
export function OptionsSummary({
  stats,
  spot
}: {
  stats: OptionsStats
  spot: number | undefined
}): React.JSX.Element | null {
  const { chains, gex } = stats
  const now = Date.now() / 1000
  const nearest = chains[0]
  const em = nearest && spot !== undefined ? expectedMove(nearest, spot, now) : undefined
  const rr = nearest && spot !== undefined ? riskReversal25(nearest, spot, now) : undefined
  const pc = useMemo(() => putCallRatio(chains), [chains])
  const split = useMemo(() => (gex ? gexSplit(gex) : undefined), [gex])

  if (chains.length === 0 && !gex)
    return stats.busy ? <div className="wl-hint small">{t('loading')}</div> : null
  return (
    <div className="opt-summary">
      {em && (
        <div className="opt-em" title={t('optEmTip')}>
          <span>
            {t('optEmTitle').replace('{date}', formatExpiry(em.expiration))} ·{' '}
            {timeLeft(em.seconds)}
          </span>
          <b>
            ±{num(em.move)} (±{num(em.pct * 100, 1)}%)
          </b>
          <InfoDot text={t('optEmTip')} align="right" />
        </div>
      )}
      <div className="opt-tiles">
        {gex && (
          <Tile
            label={t('optRegime')}
            value={gex.total < 0 ? t('optRegimeShort') : t('optRegimeLong')}
            note={
              gex.flip === undefined
                ? t('optRegimeAll').replace('{n}', String(gex.expirations.length))
                : `${t('gexFlip')} ${num(gex.flip)}`
            }
            tip={t('optRegimeTip')}
            tone={gex.total < 0 ? 'down' : 'up'}
          />
        )}
        {pc.oi !== undefined && (
          <Tile
            label={t('optPc')}
            value={num(pc.oi)}
            note={pc.oi >= 1 ? t('optPcPuts') : t('optPcCalls')}
            tip={t('optPcTip')
              .replace('{n}', String(pc.expirations))
              .replace('{vol}', pc.volume === undefined ? '—' : num(pc.volume))}
            tone={pc.oi >= 1 ? 'down' : 'up'}
          />
        )}
        {rr && (
          <Tile
            label={t('optRr')}
            value={`${rr.value > 0 ? '+' : ''}${num(rr.value, 1)}`}
            note={rr.value < 0 ? t('optRrPuts') : t('optRrCalls')}
            tip={t('optRrTip')
              .replace('{date}', formatExpiry(rr.expiration))
              .replace('{c}', `${num(rr.call.strike)} (${num(rr.call.iv * 100, 1)}%)`)
              .replace('{p}', `${num(rr.put.strike)} (${num(rr.put.iv * 100, 1)}%)`)}
            tone={rr.value < 0 ? 'down' : 'up'}
          />
        )}
        {split?.top && (
          <Tile
            label={t('optTop')}
            value={`${num(split.top.strike)} · ${money(split.top.net)}`}
            note={t('optTopNote')}
            tip={t('optTopTip')}
            tone={split.top.net < 0 ? 'down' : 'up'}
          />
        )}
        {split && (
          <Tile
            label={t('optSides')}
            value={`${money(split.above)} / ${money(split.below)}`}
            note={
              Math.abs(split.above) >= Math.abs(split.below)
                ? t('optSidesAbove')
                : t('optSidesBelow')
            }
            tip={t('optSidesTip')}
          />
        )}
      </div>
    </div>
  )
}

// Term structure: one row per expiry of the next two months, from the chains already loaded
export function OptionsVolatility({
  stats,
  spot
}: {
  stats: OptionsStats
  spot: number | undefined
}): React.JSX.Element {
  const now = Date.now() / 1000
  const rows =
    spot === undefined
      ? []
      : stats.chains.map((c) => ({
          expiration: c.expiration,
          em: expectedMove(c, spot, now),
          rr: riskReversal25(c, spot, now)
        }))
  if (rows.length === 0)
    return <div className="wl-hint small">{stats.busy ? t('loading') : t('optVolNone')}</div>
  return (
    <div className="opt-body">
      <div className="oc-label opt-suggest-title">
        {t('optVolTitle')} <InfoDot text={t('optVolTip')} align="right" />
      </div>
      <div className="h-scroll">
        <table className="qt opt-table opt-term">
          <thead>
            <tr>
              <th className="opt-first">{t('optExpiry')}</th>
              <th>{t('optLeft')}</th>
              <th>{t('optAtmIv')}</th>
              <th>{t('optEmShort')}</th>
              <th>{t('optRr')}</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.expiration}>
                <td className="opt-strike opt-first">{formatExpiry(r.expiration)}</td>
                <td>{timeLeft(secondsToExpiry(r.expiration, now))}</td>
                <td>{r.em?.atmIv === undefined ? '—' : `${num(r.em.atmIv * 100, 1)}%`}</td>
                <td>{r.em ? `±${num(r.em.move)} (±${num(r.em.pct * 100, 1)}%)` : '—'}</td>
                <td>{r.rr ? `${r.rr.value > 0 ? '+' : ''}${num(r.rr.value, 1)}` : '—'}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  )
}
