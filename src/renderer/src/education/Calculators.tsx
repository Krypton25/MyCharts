import { useState } from 'react'
import NumberInput from '../components/NumberInput'
import { t, type TextKey } from '../i18n'
import {
  afterLosses,
  breakevenRate,
  contractsFor,
  expectancy,
  greeks,
  intrinsic,
  liquidationPrice,
  positionSize,
  profitFactor,
  recovery,
  rewardRisk,
  streakChance
} from './calc'

// Small calculators shown inside a concept card. They start on the numbers of the lesson's worked example.

const num = (v: number, digits = 2): string =>
  v.toLocaleString('en-US', { maximumFractionDigits: digits })
const pct = (v: number, digits = 1): string => `${num(v * 100, digits)}%`
const signedR = (v: number): string => `${v > 0 ? '+' : v < 0 ? '−' : ''}${num(Math.abs(v))}R`

type Fields = Record<string, number>
type Row = [label: TextKey, value: string, strong?: boolean]

function Sheet<T extends Fields>({
  start,
  labels,
  compute,
  error,
  children
}: {
  start: T
  labels: Record<keyof T, TextKey>
  compute: (v: T) => Row[] | null
  error: TextKey
  children?: React.ReactNode
}): React.JSX.Element {
  const [values, setValues] = useState(start)
  const rows = compute(values)
  return (
    <div className="edu-calc">
      <div className="edu-calc-title">{t('eduCalculator')}</div>
      {children}
      <div className="edu-calc-inputs">
        {(Object.keys(start) as (keyof T & string)[]).map((k) => (
          <label key={k}>
            <span>{t(labels[k])}</span>
            <NumberInput
              value={values[k]}
              onChange={(v) => setValues((old) => ({ ...old, [k]: v }))}
            />
          </label>
        ))}
      </div>
      {rows ? (
        <dl className="edu-calc-out">
          {rows.map(([label, value, strong]) => (
            <div key={label} className={strong ? 'strong' : undefined}>
              <dt>{t(label)}</dt>
              <dd>{value}</dd>
            </div>
          ))}
        </dl>
      ) : (
        <p className="edu-calc-error">{t(error)}</p>
      )}
    </div>
  )
}

function SizeCalc(): React.JSX.Element {
  return (
    <Sheet
      start={{ capital: 10000, risk: 1, entry: 50, stop: 48 }}
      labels={{ capital: 'eduCapital', risk: 'eduRiskPct', entry: 'eduEntry', stop: 'eduStop' }}
      error="eduCheckInputs"
      compute={({ capital, risk, entry, stop }) => {
        const r = positionSize(capital, risk, entry, stop)
        return (
          r && [
            ['eduRisked', num(r.risked)],
            ['eduStopDistance', `${num(r.distance, 6)} (${pct(r.distance / entry, 2)})`],
            ['eduUnits', num(r.units, 6), true],
            ['eduPositionValue', num(r.value)],
            ['eduLeverageNeeded', `${num(r.leverage)}×`]
          ]
        )
      }}
    />
  )
}

function RatioCalc(): React.JSX.Element {
  return (
    <Sheet
      start={{ entry: 100, stop: 95, target: 110 }}
      labels={{ entry: 'eduEntry', stop: 'eduStop', target: 'eduTarget' }}
      error="eduCheckPrices"
      compute={({ entry, stop, target }) => {
        const r = rewardRisk(entry, stop, target)
        return r === null
          ? null
          : [
              ['eduRatio', num(r), true],
              ['eduBreakeven', pct(breakevenRate(r))]
            ]
      }}
    />
  )
}

function RecoveryCalc(): React.JSX.Element {
  return (
    <Sheet
      start={{ loss: 20 }}
      labels={{ loss: 'eduLoss' }}
      error="eduLossRange"
      compute={({ loss }) =>
        loss > 0 && loss < 100 ? [['eduGainNeeded', `+${pct(recovery(loss / 100))}`, true]] : null
      }
    />
  )
}

function ExpectancyCalc(): React.JSX.Element {
  return (
    <Sheet
      start={{ rate: 40, win: 2, loss: 1 }}
      labels={{ rate: 'eduWinRate', win: 'eduAvgWin', loss: 'eduAvgLoss' }}
      error="eduRateRange"
      compute={({ rate, win, loss }) => {
        if (!(rate >= 0 && rate <= 100 && win > 0 && loss > 0)) return null
        const e = expectancy(rate / 100, win, loss)
        const pf = profitFactor(rate / 100, win, loss)
        return [
          ['eduExpectancy', signedR(e), true],
          ['eduPer100', signedR(e * 100)],
          ['eduProfitFactor', pf === null ? '∞' : num(pf)],
          ['eduBreakeven', pct(breakevenRate(win / loss))]
        ]
      }}
    />
  )
}

function LeverageCalc(): React.JSX.Element {
  const [long, setLong] = useState(true)
  return (
    <Sheet
      start={{ entry: 100, leverage: 10, maintenance: 0.5 }}
      labels={{ entry: 'eduEntry', leverage: 'eduLeverage', maintenance: 'eduMaintenance' }}
      error="eduLiqRange"
      compute={({ entry, leverage, maintenance }) => {
        const p = liquidationPrice(entry, leverage, maintenance / 100, long)
        if (p === null) return null
        const move = p / entry - 1
        return [
          ['eduLiqPrice', num(p, 4), true],
          ['eduLiqMove', `${move > 0 ? '+' : '−'}${pct(Math.abs(move), 2)}`],
          ['eduLiqMoveOnMargin', num(1000 / leverage)]
        ]
      }}
    >
      <div className="edu-calc-side">
        {([true, false] as const).map((side) => (
          <button
            key={String(side)}
            className={'pill' + (side === long ? ' on' : '')}
            aria-pressed={side === long}
            onClick={() => setLong(side)}
          >
            {t(side ? 'eduLong' : 'eduShort')}
          </button>
        ))}
      </div>
    </Sheet>
  )
}

const signed = (v: number, digits: number): string =>
  `${v < 0 ? '−' : ''}${num(Math.abs(v), digits)}`

function GreeksCalc(): React.JSX.Element {
  const [call, setCall] = useState(true)
  return (
    <Sheet
      start={{ spot: 100, strike: 100, days: 30, iv: 30, rate: 4 }}
      labels={{
        spot: 'eduSpotPrice',
        strike: 'eduStrike',
        days: 'eduDays',
        iv: 'eduIv',
        rate: 'eduRate'
      }}
      error="eduOptionRange"
      compute={({ spot, strike, days, iv, rate }) => {
        const g = greeks({ spot, strike, years: days / 365, iv: iv / 100, rate: rate / 100, call })
        if (!g) return null
        const inside = intrinsic(spot, strike, call)
        return [
          ['eduPremium', num(g.price), true],
          ['eduIntrinsic', `${num(inside)} / ${signed(g.price - inside, 2)}`],
          ['eduBreakevenPrice', num(call ? strike + g.price : strike - g.price)],
          ['eduDelta', signed(g.delta, 3)],
          ['eduGamma', signed(g.gamma, 4)],
          ['eduTheta', signed(g.theta, 3)],
          ['eduVega', signed(g.vega, 3)],
          ['eduRho', signed(g.rho, 3)],
          ['eduVanna', signed(g.vanna, 4)],
          ['eduCharm', signed(g.charm, 4)]
        ]
      }}
    >
      <div className="edu-calc-side">
        {([true, false] as const).map((side) => (
          <button
            key={String(side)}
            className={'pill' + (side === call ? ' on' : '')}
            aria-pressed={side === call}
            onClick={() => setCall(side)}
          >
            {t(side ? 'eduCall' : 'eduPut')}
          </button>
        ))}
      </div>
    </Sheet>
  )
}

function ContractsCalc(): React.JSX.Element {
  return (
    <Sheet
      start={{ capital: 50000, risk: 1, loss: 2.93, size: 100 }}
      labels={{
        capital: 'eduCapital',
        risk: 'eduRiskPct',
        loss: 'eduLossPerShare',
        size: 'eduContractSize'
      }}
      error="eduContractsRange"
      compute={({ capital, risk, loss, size }) => {
        const r = contractsFor(capital, risk, loss, size)
        return (
          r && [
            ['eduRisked', num(r.risked)],
            ['eduLossPerContract', num(r.perContract)],
            ['eduContracts', num(r.contracts), true],
            ['eduRealRisk', num(r.contracts * r.perContract)]
          ]
        )
      }}
    />
  )
}

function StreakCalc(): React.JSX.Element {
  return (
    <Sheet
      start={{ rate: 50, run: 6, trades: 100, risk: 1 }}
      labels={{ rate: 'eduWinRate', run: 'eduStreak', trades: 'eduTrades', risk: 'eduRiskPct' }}
      error="eduStreakRange"
      compute={({ rate, run, trades, risk }) => {
        const whole = (v: number, max: number): boolean => Number.isInteger(v) && v >= 1 && v <= max
        if (!(rate >= 0 && rate <= 100 && whole(run, 50) && whole(trades, 5000))) return null
        if (!(risk > 0 && risk < 100)) return null
        return [
          ['eduStreakChance', pct(streakChance(1 - rate / 100, run, trades)), true],
          ['eduStreakLeft', pct(afterLosses(risk / 100, run))]
        ]
      }}
    />
  )
}

const ALL = {
  size: SizeCalc,
  ratio: RatioCalc,
  recovery: RecoveryCalc,
  expectancy: ExpectancyCalc,
  leverage: LeverageCalc,
  streak: StreakCalc,
  greeks: GreeksCalc,
  contracts: ContractsCalc
}

export type CalcId = keyof typeof ALL

export default function Calculator({ id }: { id: CalcId }): React.JSX.Element {
  const Body = ALL[id]
  return <Body />
}
