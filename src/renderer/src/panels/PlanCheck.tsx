import { useMemo, useState } from 'react'
import InfoDot from '../components/InfoDot'
import Segmented from '../components/Segmented'
import { t } from '../i18n'
import { formatPrice } from '../lib/format'
import { addJournalEntry } from '../lib/journalStore'
import { EMPTY_PLAN, planOf, type PlanDraft } from '../lib/planDraft'
import { farText, problemText } from '../lib/planText'
import { planLines, type PlanLine } from '../lib/planLines'
import { symbolLabel } from '../lib/symbolLabel'
import { timeframeLabel } from '../lib/timeframes'
import { usePlanData } from '../lib/usePlanData'
import {
  PLAN_STYLES,
  planProblem,
  ratePlan,
  styleOf,
  type PlanRating,
  type TradePlan
} from '../../../shared/planCheck'
import { planChecks, tally, type ManualId } from '../../../shared/planConfluence'
import type { Timeframe } from '../../../shared/types'
import PlanSections from './PlanSections'
import PlanTicker, { type Ticker } from './PlanTicker'

const GRADE_TEXT = { A: 'pcGradeA', B: 'pcGradeB', C: 'pcGradeC', D: 'pcGradeD' } as const
const GRADE_CLASS = { A: 'good', B: 'good', C: 'fair', D: 'poor' } as const

function Verdict({ rating, lines }: { rating: PlanRating; lines: PlanLine[] }): React.JSX.Element {
  const { grade, score, capped, criteria } = rating
  const rated = criteria.filter((c) => c.points !== null).length
  const notes = [
    ...(capped ? [t(capped === 'rr' ? 'pcCapRr' : 'pcCapWeak')] : []),
    ...(rated < criteria.length
      ? [t('pcRated').replace('{n}', String(rated)).replace('{total}', String(criteria.length))]
      : [])
  ]
  const count = tally(lines.filter((l) => l.section === 'technicals'))
  return (
    <div className="pc-verdict">
      <b className={'pc-grade ' + (grade ? GRADE_CLASS[grade] : 'na')}>{grade ?? '—'}</b>
      <div className="pc-verdict-text">
        <div>
          {grade ? t(GRADE_TEXT[grade]) : t('pcNoGrade')}
          {score !== null && <span className="pc-score"> {score}/100</span>}
        </div>
        {notes.length > 0 && <div className="wl-hint small">{notes.join(' ')}</div>}
        <div className="wl-hint small">
          {t('pcConfluence')
            .replace('{g}', String(count.good))
            .replace('{f}', String(count.fair))
            .replace('{p}', String(count.poor))}
        </div>
      </div>
    </div>
  )
}

// Saves the plan and its grade as they are on screen; a changed plan can be saved again
function SavePlan({
  ticker,
  plan,
  rating,
  lines,
  onSaved
}: {
  ticker: Ticker
  plan: TradePlan
  rating: PlanRating
  lines: PlanLine[]
  onSaved: () => void
}): React.JSX.Element {
  const [result, setResult] = useState<{ key: string; ok: boolean } | null>(null)
  const [busy, setBusy] = useState(false)
  const key = JSON.stringify([ticker, plan, lines.map((l) => l.ticked)])
  const shown = result?.key === key ? result : null
  const save = async (): Promise<void> => {
    setBusy(true)
    const ok = await addJournalEntry({
      kind: 'note',
      providerId: ticker.providerId,
      symbol: ticker.symbol,
      text: '',
      plan: {
        ...plan,
        score: rating.score,
        grade: rating.grade,
        lines: lines.map(({ label, status, why, section, ticked }) => ({
          label,
          status,
          why,
          section,
          ...(ticked === undefined ? {} : { ticked })
        }))
      }
    })
    setBusy(false)
    setResult({ key, ok })
    if (ok) onSaved()
  }
  return (
    <>
      <button className="pill on pc-save" disabled={busy || shown?.ok} onClick={() => void save()}>
        {t(shown?.ok ? 'pcSaved' : 'pcSave')}
      </button>
      {shown?.ok === false && <div className="srv-warn">{t('pcSaveError')}</div>}
    </>
  )
}

// Plan check, tab of the Paper trading panel: the user's plan rated by rules (shared/planCheck.ts) as it is typed.
// The ticker and the style are the chart's until a price is typed: from then on they stay (PlanDraft.frozen).
function PlanCheck({
  providerId,
  symbol,
  timeframe,
  draft,
  onDraft
}: {
  providerId: string
  symbol: string
  timeframe: Timeframe
  draft: PlanDraft
  onDraft: (draft: PlanDraft) => void
}): React.JSX.Element {
  const ticker = draft.ticker ?? draft.frozen?.ticker ?? { providerId, symbol }
  const { frozen } = draft
  const held = frozen && (frozen.savedOn ?? timeframe) === timeframe ? frozen.style : null
  const style = draft.style ?? held ?? styleOf(timeframe)
  const { data, confluence, eventsPending } = usePlanData(
    ticker.providerId,
    ticker.symbol,
    style,
    timeframe
  )
  const plan = useMemo(() => planOf(draft, style), [draft, style])
  const problem = planProblem(plan)
  const rating = useMemo(
    () => (data && planProblem(plan) === null ? ratePlan(plan, data) : null),
    [data, plan]
  )
  const lines = useMemo(
    () =>
      rating && confluence
        ? planLines({
            rating,
            plan,
            checks: planChecks(plan, confluence, timeframeLabel),
            ticks: draft.ticks,
            eventsPending
          })
        : [],
    [rating, confluence, plan, draft.ticks, eventsPending]
  )
  const toggleTick = (id: ManualId): void =>
    onDraft({
      ...draft,
      ticks: draft.ticks.includes(id) ? draft.ticks.filter((x) => x !== id) : [...draft.ticks, id]
    })
  const onChart = ticker.providerId === providerId && ticker.symbol === symbol
  const setPrice = (key: 'entry' | 'stop' | 'target', value: string): void => {
    const next = { ...draft, [key]: value }
    onDraft({ ...next, frozen: next.entry || next.stop || next.target ? { ticker, style } : null })
  }
  const price = (
    key: 'entry' | 'stop' | 'target',
    label: 'pcEntry' | 'pcStop' | 'pcTarget'
  ): React.JSX.Element => (
    <label className="j-field">
      <span className="oc-label">{t(label)}</span>
      <input
        className="st-input"
        inputMode="decimal"
        value={draft[key]}
        onChange={(e) => setPrice(key, e.target.value)}
      />
    </label>
  )
  const last = data?.price ?? null
  return (
    <div className="plan-check">
      <div className="pc-row">
        <PlanTicker
          ticker={ticker}
          onPick={(next) =>
            onDraft({ ...EMPTY_PLAN, side: draft.side, style: draft.style, ticker: next })
          }
        />
        <Segmented
          value={draft.side}
          options={[
            { value: 'long', label: t('jLong') },
            { value: 'short', label: t('jShort') }
          ]}
          onChange={(side) => onDraft({ ...draft, side })}
        />
        <InfoDot
          text={[t('pcAbout1'), t('pcAbout2'), t('pcAbout3'), t('pcAbout4')]}
          align="right"
        />
      </div>
      <div
        className="pc-style"
        title={t('pcStyleTip')
          .replace('{tfs}', PLAN_STYLES[style].tfs.map(timeframeLabel).join(' '))
          .replace('{atr}', timeframeLabel(PLAN_STYLES[style].atrTf))}
      >
        <Segmented
          value={style}
          options={[
            { value: 'intraday', label: t('pcIntraday') },
            { value: 'swing', label: t('pcSwing') },
            { value: 'position', label: t('pcPosition') }
          ]}
          onChange={(next) => onDraft({ ...draft, style: next })}
        />
      </div>
      <div className="pc-row">
        {price('entry', 'pcEntry')}
        {price('stop', 'pcStop')}
        {price('target', 'pcTarget')}
      </div>
      <div className="pc-row pc-links">
        {last !== null && (
          <button
            className="link-btn"
            title={t('pcLastTip')}
            onClick={() => setPrice('entry', String(last))}
          >
            {t('pcLast').replace('{p}', formatPrice(last))}
          </button>
        )}
        {!onChart && (
          <button className="link-btn" onClick={() => onDraft({ ...EMPTY_PLAN, side: draft.side })}>
            {t('pcUseChart').replace('{s}', symbolLabel(providerId, symbol))}
          </button>
        )}
        {(draft.entry || draft.stop || draft.target) && (
          <button
            className="link-btn"
            onClick={() =>
              onDraft({ ...draft, entry: '', stop: '', target: '', ticks: [], frozen: null })
            }
          >
            {t('pcClear')}
          </button>
        )}
      </div>
      {problem !== null ? (
        <div className={problem === 'price' ? 'wl-hint small' : 'srv-warn'}>
          {problemText(problem, plan.side)}
        </div>
      ) : rating === null ? (
        <div className="wl-hint small">{t('pcLoading')}</div>
      ) : (
        <>
          {rating.farPct !== null && <div className="srv-warn">{farText(rating.farPct)}</div>}
          <Verdict rating={rating} lines={lines} />
          <PlanSections lines={lines} onTick={toggleTick} />
          {!eventsPending && (
            <SavePlan
              ticker={ticker}
              plan={plan}
              rating={rating}
              lines={lines}
              onSaved={() => onDraft({ ...draft, frozen: { ticker, style, savedOn: timeframe } })}
            />
          )}
        </>
      )}
    </div>
  )
}

export default PlanCheck
