import { t, type TextKey } from '../i18n'
import ScreenerScriptFilter from './ScreenerScriptFilter'
import ScriptLinePicker from './ScriptLinePicker'
import NumberInput from '../components/NumberInput'
import StrategyRiskPlan from './StrategyRiskPlan'
import { OP_LABEL } from '../lib/screenerLabels'
import { TIMEFRAME_GROUPS, timeframeLabel } from '../lib/timeframes'
import { isPlainScript } from '../../../shared/scriptLanguage'
import type { Timeframe } from '../../../shared/types'
import {
  MEASURE_LABEL,
  measureHasLength,
  FILTER_OPS,
  MEASURES,
  MEASURE_DEFAULT_LENGTH,
  type FilterOp,
  type MeasureId
} from '../../../shared/screener'
import {
  MAX_PYRAMIDING,
  MAX_RULE_CONDITIONS,
  PRICE_FIELDS,
  RULE_LOOKBACK_MAX,
  RULE_SIDES,
  groupsOf,
  MAX_SPAN,
  LINE_EVENTS,
  LINE_REFS,
  PRICE_EVENTS,
  PRICE_REFS,
  eventHasSpan,
  isLineEvent,
  type PriceEvent,
  type PriceRef,
  type PriceField,
  type RuleCondition,
  type RuleGroup,
  type RuleGroupId,
  type RuleSet,
  type RuleSide
} from '../../../shared/ruleStrategy'
import type { IndicatorsApi } from '../lib/useIndicatorManager'

const SIDE_LABEL: Record<RuleSide, TextKey> = {
  long: 'ruleSideLong',
  short: 'ruleSideShort',
  both: 'ruleSideBoth'
}
const GROUP_LABEL: Record<RuleGroupId, TextKey> = {
  enterLong: 'ruleEnterLong',
  exitLong: 'ruleExitLong',
  enterShort: 'ruleEnterShort',
  exitShort: 'ruleExitShort'
}
const FIELD_LABEL: Record<PriceField, TextKey> = {
  close: 'ruleFieldClose',
  changePct: 'ruleFieldChange',
  volume: 'ruleFieldVolume'
}
// 'slope': a priceVs condition whose event reads the line alone (isLineEvent)
type Kind = RuleCondition['kind'] | 'slope'
const kindOf = (c: RuleCondition): Kind =>
  c.kind === 'priceVs' && isLineEvent(c.event) ? 'slope' : c.kind
const SIDE_EVENTS = PRICE_EVENTS.filter((e) => !isLineEvent(e))

const EVENT_LABEL: Record<PriceEvent, TextKey> = {
  above: 'ruleEvAbove',
  below: 'ruleEvBelow',
  crossUp: 'ruleEvCrossUp',
  crossDown: 'ruleEvCrossDown',
  bounceUp: 'ruleEvBounceUp',
  bounceDown: 'ruleEvBounceDown',
  touch: 'ruleEvTouch',
  vUp: 'ruleEvVUp',
  vDown: 'ruleEvVDown',
  holdAbove: 'ruleEvHoldAbove',
  holdBelow: 'ruleEvHoldBelow',
  rising: 'ruleEvRising',
  falling: 'ruleEvFalling'
}
const EVENT_TIP: Partial<Record<PriceEvent, TextKey>> = {
  bounceUp: 'ruleEvBounceUpTip',
  bounceDown: 'ruleEvBounceDownTip',
  vUp: 'ruleEvVUpTip',
  vDown: 'ruleEvVDownTip'
}
const SPAN_LABEL: Partial<Record<PriceEvent, TextKey>> = {
  vUp: 'ruleSpanV',
  vDown: 'ruleSpanV',
  rising: 'ruleSpanSlope',
  falling: 'ruleSpanSlope'
}
const REF_LABEL: Record<PriceRef, TextKey> = {
  level: 'ruleRefLevel',
  sma: 'ruleRefSma',
  ema: 'ruleRefEma',
  highN: 'ruleRefHighN',
  lowN: 'ruleRefLowN',
  line: 'ruleRefLine'
}

function newCondition(kind: Kind): RuleCondition {
  if (kind === 'priceVs' || kind === 'slope')
    return {
      kind: 'priceVs',
      event: kind === 'slope' ? 'rising' : 'crossUp',
      ref: 'sma',
      value: 50,
      span: kind === 'slope' ? 1 : 5,
      lookback: 1,
      scriptId: '',
      name: '',
      plot: ''
    }
  if (kind === 'measure')
    return { kind, measure: 'rsi', length: 14, op: 'crossUp', value: 30, lookback: 1 }
  if (kind === 'script')
    return {
      kind,
      scriptId: '',
      name: '',
      op: 'crossUp',
      plot: '',
      vs: 'level',
      value: 0,
      plot2: '',
      lookback: 1
    }
  return { kind: 'price', field: 'close', op: '>', value: 0, lookback: 1 }
}

interface Props {
  rules: RuleSet
  onChange: (next: RuleSet) => void
  indicators: IndicatorsApi | null // scripts of the library, and their settings on the active chart
  providerId: string
  symbol: string
  timeframe: Timeframe // read by the conditions that do not pick their own: the chart's, or D for another symbol
  fromChart: boolean
}

// The groups of conditions of a strategy built without Pine (shared/ruleStrategy.ts). Each condition is a filter of
// the screener read on every bar: a figure of the bar, a measure (RSI, MACD...), or the signal of a script.
export default function StrategyRules({
  rules,
  onChange,
  indicators,
  providerId,
  symbol,
  timeframe,
  fromChart
}: Props): React.JSX.Element {
  // every Pine / JavaScript script but the app's own (volume profile), as in the screener
  const scripts = (indicators?.scripts ?? []).filter((s) => !s.native && !isPlainScript(s.code))
  const setGroup = (id: RuleGroupId, patch: Partial<RuleGroup>): void =>
    onChange({ ...rules, groups: { ...rules.groups, [id]: { ...rules.groups[id], ...patch } } })

  const numberInput = (value: number, set: (v: number) => void, width = 70): React.JSX.Element => (
    <NumberInput value={value} onChange={set} width={width} />
  )
  const opSelect = (value: FilterOp, set: (op: FilterOp) => void): React.JSX.Element => (
    <select className="tf-select" value={value} onChange={(e) => set(e.target.value as FilterOp)}>
      {FILTER_OPS.map((op) => (
        <option key={op} value={op}>
          {OP_LABEL[op]}
        </option>
      ))}
    </select>
  )
  const lookbackInput = (value: number, set: (v: number) => void): React.JSX.Element => (
    <>
      <span className="oc-label" title={t('ruleLookbackTip')}>
        {t('scrWithin')}
      </span>
      {numberInput(value, (v) => set(Math.max(1, Math.min(RULE_LOOKBACK_MAX, Math.round(v)))), 48)}
      <span className="oc-label">{t('scrLastBars')}</span>
    </>
  )

  // a condition of a group: `set` replaces it, `remove` takes it out
  const conditionRow = (
    c: RuleCondition,
    i: number,
    set: (next: RuleCondition) => void,
    remove: () => void
  ): React.JSX.Element => (
    <div className="scr-filter" key={i}>
      <select
        className="tf-select rule-tf"
        title={t('ruleTfTip')}
        value={c.timeframe ?? ''}
        onChange={(e) => {
          const tf = e.target.value as Timeframe | ''
          const { timeframe: _old, ...rest } = c
          set((tf === '' ? rest : { ...rest, timeframe: tf }) as RuleCondition)
        }}
      >
        <option value="">
          {fromChart
            ? `${t('stratTfChart')} (${timeframeLabel(timeframe)})`
            : timeframeLabel(timeframe)}
        </option>
        {TIMEFRAME_GROUPS.map((g) => (
          <optgroup key={g.labelKey} label={t(g.labelKey)}>
            {g.items.map((o) => (
              <option key={o.value} value={o.value}>
                {o.label}
              </option>
            ))}
          </optgroup>
        ))}
      </select>
      <select
        className="tf-select"
        value={kindOf(c)}
        title={kindOf(c) === 'slope' ? t('ruleKindSlopeTip') : undefined}
        onChange={(e) =>
          set({
            ...newCondition(e.target.value as Kind),
            ...(c.timeframe ? { timeframe: c.timeframe } : {})
          })
        }
      >
        <option value="priceVs">{t('ruleKindPriceVs')}</option>
        <option value="slope" title={t('ruleKindSlopeTip')}>
          {t('ruleKindSlope')}
        </option>
        <option value="price">{t('ruleKindPrice')}</option>
        <option value="measure">{t('scrKindMeasure')}</option>
        <option value="script">{t('scrKindScript')}</option>
      </select>
      {c.kind === 'script' && (
        <ScreenerScriptFilter
          f={c}
          scripts={scripts}
          providerId={providerId}
          symbol={symbol}
          chartInputs={indicators?.active.find((a) => a.scriptId === c.scriptId)?.inputs}
          onChange={(next) => set(next)}
          numberInput={numberInput}
        />
      )}
      {c.kind === 'price' && (
        <>
          <select
            className="tf-select"
            value={c.field}
            onChange={(e) => set({ ...c, field: e.target.value as PriceField })}
          >
            {PRICE_FIELDS.map((k) => (
              <option key={k} value={k}>
                {t(FIELD_LABEL[k])}
              </option>
            ))}
          </select>
          {opSelect(c.op, (op) => set({ ...c, op }))}
          {numberInput(c.value, (v) => set({ ...c, value: v }))}
          {lookbackInput(c.lookback, (v) => set({ ...c, lookback: v }))}
        </>
      )}
      {c.kind === 'priceVs' && (
        <>
          <select
            className="tf-select"
            value={c.event}
            title={EVENT_TIP[c.event] ? t(EVENT_TIP[c.event] as TextKey) : undefined}
            onChange={(e) => set({ ...c, event: e.target.value as PriceEvent })}
          >
            {(isLineEvent(c.event) ? LINE_EVENTS : SIDE_EVENTS).map((ev) => (
              <option key={ev} value={ev}>
                {t(EVENT_LABEL[ev])}
              </option>
            ))}
          </select>
          <select
            className="tf-select"
            value={c.ref}
            onChange={(e) => {
              const ref = e.target.value as PriceRef
              // a sensible number for the new reference: a length, or the level left as it was
              const value =
                ref === 'level' || ref === 'line'
                  ? c.value
                  : ref === 'sma' || ref === 'ema'
                    ? 50
                    : 20
              set({ ...c, ref, value })
            }}
          >
            {(isLineEvent(c.event) ? LINE_REFS : PRICE_REFS).map((r) => (
              <option key={r} value={r}>
                {t(REF_LABEL[r])}
              </option>
            ))}
          </select>
          {c.ref === 'line' ? (
            <ScriptLinePicker
              value={c}
              scripts={scripts}
              providerId={providerId}
              symbol={symbol}
              chartInputs={indicators?.active.find((a) => a.scriptId === c.scriptId)?.inputs}
              onChange={(line) => set({ ...c, ...line })}
            />
          ) : (
            numberInput(
              c.value,
              (v) =>
                set({
                  ...c,
                  value: c.ref === 'level' ? v : Math.max(1, Math.round(v))
                }),
              c.ref === 'level' ? 70 : 50
            )
          )}
          {eventHasSpan(c.event) && (
            <>
              <span
                className="oc-label"
                title={t(isLineEvent(c.event) ? 'ruleSpanSlopeTip' : 'ruleSpanTip')}
              >
                {t(SPAN_LABEL[c.event] ?? 'ruleSpanHold')}
              </span>
              {numberInput(
                c.span,
                (v) =>
                  set({
                    ...c,
                    span: Math.max(1, Math.min(MAX_SPAN, Math.round(v)))
                  }),
                46
              )}
              <span className="oc-label">
                {t(isLineEvent(c.event) ? 'ruleBarsBefore' : 'ruleBars')}
              </span>
            </>
          )}
          {lookbackInput(c.lookback, (v) => set({ ...c, lookback: v }))}
        </>
      )}
      {c.kind === 'measure' && (
        <>
          <select
            className="tf-select"
            value={c.measure}
            onChange={(e) => {
              const m = e.target.value as MeasureId
              set({ ...c, measure: m, length: MEASURE_DEFAULT_LENGTH[m] })
            }}
          >
            {MEASURES.map((m) => (
              <option key={m} value={m}>
                {MEASURE_LABEL[m]}
              </option>
            ))}
          </select>
          {measureHasLength(c.measure) &&
            numberInput(c.length, (v) => set({ ...c, length: Math.max(2, Math.round(v)) }), 50)}
          {opSelect(c.op, (op) => set({ ...c, op }))}
          {numberInput(c.value, (v) => set({ ...c, value: v }))}
          {lookbackInput(c.lookback ?? 1, (v) => set({ ...c, lookback: v }))}
        </>
      )}
      <button className="lm-x" title={t('ruleRemove')} onClick={remove}>
        ×
      </button>
    </div>
  )

  // A group of conditions: its title, AND / OR, the add button, its conditions
  const groupBlock = (
    title: React.ReactNode,
    g: RuleGroup,
    setG: (patch: Partial<RuleGroup>) => void,
    empty: string,
    key?: string
  ): React.JSX.Element => (
    <div className="rule-group" key={key}>
      <div className="rule-group-head">
        {title}
        {g.conditions.length > 1 && (
          <select
            className="tf-select"
            value={g.join}
            title={t('ruleJoinTip')}
            onChange={(e) => setG({ join: e.target.value === 'or' ? 'or' : 'and' })}
          >
            <option value="and">{t('ruleJoinAnd')}</option>
            <option value="or">{t('ruleJoinOr')}</option>
          </select>
        )}
        <button
          className="pill"
          disabled={g.conditions.length >= MAX_RULE_CONDITIONS}
          onClick={() => setG({ conditions: [...g.conditions, newCondition('priceVs')] })}
        >
          + {t('ruleAdd')}
        </button>
      </div>
      {g.conditions.length === 0 ? (
        <div className="wl-hint small">{empty}</div>
      ) : (
        g.conditions.map((c, i) =>
          conditionRow(
            c,
            i,
            (next) => setG({ conditions: g.conditions.map((x, k) => (k === i ? next : x)) }),
            () => setG({ conditions: g.conditions.filter((_, k) => k !== i) })
          )
        )
      )}
    </div>
  )

  return (
    <div className="rule-builder">
      <label className="al-field">
        <span>{t('ruleSide')}</span>
        <select
          className="tf-select"
          value={rules.side}
          onChange={(e) => onChange({ ...rules, side: e.target.value as RuleSide })}
        >
          {RULE_SIDES.map((s) => (
            <option key={s} value={s}>
              {t(SIDE_LABEL[s])}
            </option>
          ))}
        </select>
      </label>
      <label
        className="al-field"
        title={t(rules.risk.scaleIn.on ? 'rulePyramidingScaleTip' : 'rulePyramidingTip')}
      >
        <span>{t('rulePyramiding')}</span>
        <select
          className="tf-select"
          disabled={rules.risk.scaleIn.on}
          value={rules.risk.scaleIn.on ? 1 : rules.pyramiding}
          onChange={(e) => onChange({ ...rules, pyramiding: Number(e.target.value) })}
        >
          {Array.from({ length: MAX_PYRAMIDING }, (_, i) => i + 1).map((n) => (
            <option key={n} value={n}>
              {n === 1 ? t('rulePyramidingOff') : t('rulePyramidingN').replace('{n}', String(n))}
            </option>
          ))}
        </select>
      </label>
      {groupsOf(rules.side).map((id) =>
        groupBlock(
          <b className={id.endsWith('Long') ? 'up' : 'down'}>{t(GROUP_LABEL[id])}</b>,
          rules.groups[id],
          (patch) => setGroup(id, patch),
          t(id.startsWith('enter') ? 'ruleEmptyEnter' : 'ruleEmptyExit'),
          id
        )
      )}
      <StrategyRiskPlan
        risk={rules.risk}
        side={rules.side}
        onChange={(risk) => onChange({ ...rules, risk })}
        numberInput={numberInput}
        groupBlock={groupBlock}
      />
    </div>
  )
}
