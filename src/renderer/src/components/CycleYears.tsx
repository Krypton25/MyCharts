import { useMemo } from 'react'
import { t } from '../i18n'
import InfoDot from './InfoDot'
import { ClimbIcon, PeakIcon, RocketIcon, TroughIcon } from './Icons'
import { YEAR_KINDS, cyclePhase, toPct, yearCurves } from '../lib/btcRoi'
import { useSeries } from '../lib/onchainSeries'

const PRICE_IDS = ['btc-price']
const FIRST_YEAR = 2012 // the first halving: 2012 opens the first full round of the four years
const ICONS = {
  top: <PeakIcon />,
  bottom: <TroughIcon />,
  recovery: <ClimbIcon />,
  rally: <RocketIcon />
}

const signed = (v: number): string => `${v > 0 ? '+' : ''}${Math.round(v).toLocaleString('en-US')}%`

// The years of a kind since 2012, up to the first one still to come
const yearsOf = (phase: number, now: number): number[] =>
  Array.from({ length: now + 5 - FIRST_YEAR }, (_, i) => FIRST_YEAR + i).filter(
    (y) => cyclePhase(y) === phase && y - 4 <= now
  )

// The four kinds of years of the bitcoin cycle, the current one highlighted, with what each past year really returned
function CycleYears(): React.JSX.Element {
  const price = useSeries(PRICE_IDS)['btc-price']?.data?.points
  const returns = useMemo(
    () => new Map(yearCurves(price ?? []).map((c) => [c.year, toPct(c.points.at(-1)?.l ?? 0)])),
    [price]
  )
  const now = new Date().getUTCFullYear()
  return (
    <div className="oc-detail">
      <div className="oc-detail-head">
        <b>{t('cyKinds')}</b>
        <InfoDot text={t('cyKindsInfo')} align="right" />
      </div>
      <p className="cy-kinds-intro">{t('cyKindsIntro')}</p>
      <div className="cy-sig-grid">
        {YEAR_KINDS.map((k) => {
          const current = cyclePhase(now) === k.phase
          return (
            <div key={k.id} className={`cy-kind ${k.id}${current ? ' current' : ''}`}>
              <div className="cy-kind-head">
                {ICONS[k.id]}
                <b>{t(k.title)}</b>
                {current && <span className="cy-kind-now">{now}</span>}
              </div>
              <span>{t(k.text)}</span>
              <div className="cy-kind-years">
                {yearsOf(k.phase, now).map((y) => {
                  const r = y > now ? undefined : returns.get(y)
                  return (
                    <div
                      key={y}
                      className={y === now ? 'now' : undefined}
                      title={y === now ? t('cyKindSoFar') : undefined}
                    >
                      <span>{y}</span>
                      <b className={r === undefined ? '' : r >= 0 ? 'up' : 'down'}>
                        {r === undefined ? '…' : signed(r)}
                      </b>
                    </div>
                  )
                })}
              </div>
            </div>
          )
        })}
      </div>
    </div>
  )
}

export default CycleYears
