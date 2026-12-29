import { t, type TextKey } from '../i18n'
import {
  MAX_SCALE_STEPS,
  MAX_TARGETS,
  MAX_WEIGHT,
  STEP_DEFAULTS,
  STEP_TRIGGERS,
  STOP_DEFAULTS,
  STOP_LENGTH_MAX,
  STOP_MODES,
  TARGET_DEFAULTS,
  TARGET_LENGTH_MAX,
  TARGET_MODES,
  VOL_LENGTH_MAX,
  VOL_LENGTH_MIN,
  VOL_TARGET_MAX,
  newScaleStep,
  newTarget,
  stepHasSide,
  type RiskPlan,
  type RuleGroup,
  type RuleSide,
  type ScaleStep,
  type StepTrigger,
  type StopMode,
  type TargetMode,
  type TargetLevel
} from '../../../shared/ruleStrategy'

// The optional trade plan of a rule strategy (shared/ruleStrategy.ts RiskPlan): a stop-loss as invalidation, take
// profit in steps, buying in up to five parts, a size that follows the volatility. Each block has its own checkbox; all off = the rules alone.

interface Props {
  risk: RiskPlan
  side: RuleSide
  onChange: (next: RiskPlan) => void
  numberInput: (value: number, set: (v: number) => void, width?: number) => React.JSX.Element
  groupBlock: (
    title: React.ReactNode,
    g: RuleGroup,
    setG: (patch: Partial<RuleGroup>) => void,
    empty: string,
    key?: string
  ) => React.JSX.Element
}

const TRIGGER_LABEL: Record<StepTrigger, TextKey> = {
  move: 'riskTrigMove',
  atr: 'riskTrigAtr',
  r: 'riskTrigR',
  price: 'riskTrigPrice',
  rules: 'riskTrigRules'
}
const TRIGGER_TIP: Record<StepTrigger, TextKey> = {
  move: 'riskFromFirstTip',
  atr: 'riskTrigAtrTip',
  r: 'riskTrigRTip',
  price: 'riskTrigPriceTip',
  rules: 'riskTrigRulesTip'
}
// against the trade / in its favour, in the words of the direction
const DIR_LABEL: Record<RuleSide, [TextKey, TextKey]> = {
  long: ['riskDirDownLong', 'riskDirUpLong'],
  short: ['riskDirDownShort', 'riskDirUpShort'],
  both: ['riskDirAgainst', 'riskDirFavour']
}

const STOP_LABEL: Record<StopMode, TextKey> = {
  pct: 'riskStopPct',
  price: 'riskStopPrice',
  atr: 'riskStopAtr',
  swing: 'riskStopSwing',
  chandelier: 'riskStopChandelier'
}
const STOP_TIP: Record<StopMode, TextKey> = {
  pct: 'riskStopPctTip',
  price: 'riskStopPriceTip',
  atr: 'riskStopAtrTip',
  swing: 'riskStopSwingTip',
  chandelier: 'riskStopChandelierTip'
}

const TARGET_LABEL: Record<TargetMode, TextKey> = {
  pct: 'riskTgtPct',
  atr: 'riskTgtAtr',
  r: 'riskTgtR',
  swing: 'riskTgtSwing'
}
const TARGET_TIP: Record<TargetMode, TextKey> = {
  pct: 'riskFromAvgTip',
  atr: 'riskTgtAtrTip',
  r: 'riskTgtRTip',
  swing: 'riskTgtSwingTip'
}
// the step from one target to the next one added, by mode
const TARGET_STEP: Record<TargetMode, number> = { pct: 5, atr: 1, r: 1, swing: 1 }

const clampWeight = (v: number): number => Math.max(1, Math.min(MAX_WEIGHT, Math.round(v)))
const at = <T,>(list: T[], i: number, next: T): T[] => list.map((x, k) => (k === i ? next : x))

export default function StrategyRiskPlan({
  risk,
  side,
  onChange,
  numberInput,
  groupBlock
}: Props): React.JSX.Element {
  const { stop, targets, scaleIn, volatility } = risk
  const setVol = (patch: Partial<RiskPlan['volatility']>): void =>
    onChange({ ...risk, volatility: { ...volatility, ...patch } })
  const setStop = (patch: Partial<RiskPlan['stop']>): void =>
    onChange({ ...risk, stop: { ...stop, ...patch } })
  // a new mode starts from its own sensible numbers (a fixed price keeps the number typed)
  const setStopMode = (mode: StopMode): void =>
    setStop(mode === 'price' ? { mode } : { mode, ...STOP_DEFAULTS[mode] })
  const stopLength = (): React.JSX.Element =>
    numberInput(
      stop.length,
      (v) => setStop({ length: Math.max(1, Math.min(STOP_LENGTH_MAX, Math.round(v))) }),
      40
    )
  const stopValue = (width: number): React.JSX.Element =>
    numberInput(stop.value, (v) => setStop({ value: Math.max(0, v) }), width)
  const setTargets = (levels: TargetLevel[], on = targets.on): void =>
    onChange({ ...risk, targets: { on: on && levels.length > 0, levels } })
  const setScale = (patch: Partial<RiskPlan['scaleIn']>): void => {
    const next = { ...scaleIn, ...patch }
    onChange({ ...risk, scaleIn: { ...next, on: next.on && next.steps.length > 0 } })
  }
  const setLevel = (i: number, patch: Partial<TargetLevel>): void =>
    setTargets(at(targets.levels, i, { ...targets.levels[i], ...patch }))
  const clampLength = (v: number): number => Math.max(1, Math.min(TARGET_LENGTH_MAX, Math.round(v)))
  const setStep = (i: number, patch: Partial<ScaleStep>): void =>
    setScale({ steps: at(scaleIn.steps, i, { ...scaleIn.steps[i], ...patch }) })

  const sold = targets.levels.reduce((s, l) => s + l.sell, 0)
  const weights = scaleIn.first + scaleIn.steps.reduce((s, st) => s + st.weight, 0)

  const toggle = (
    on: boolean,
    set: (on: boolean) => void,
    label: TextKey,
    tip: TextKey
  ): React.JSX.Element => (
    <label className="risk-toggle" title={t(tip)}>
      <input type="checkbox" checked={on} onChange={(e) => set(e.target.checked)} />
      <b>{t(label)}</b>
    </label>
  )
  const removeBtn = (onClick: () => void, tip: TextKey): React.JSX.Element => (
    <button className="lm-x" title={t(tip)} onClick={onClick}>
      ×
    </button>
  )

  return (
    <div className="rule-group risk-plan">
      <div className="rule-group-head">
        <b>{t('riskPlan')}</b>
        <span className="oc-label">{t('riskOptional')}</span>
      </div>

      {/* stop-loss: the invalidation of the trade */}
      <div className="risk-row">
        {toggle(stop.on, (on) => setStop({ on }), 'riskStop', 'riskStopTip')}
        {stop.on && (
          <>
            <select
              className="tf-select"
              value={stop.mode}
              title={t(STOP_TIP[stop.mode])}
              onChange={(e) => setStopMode(e.target.value as StopMode)}
            >
              {STOP_MODES.map((m) => (
                <option key={m} value={m} title={t(STOP_TIP[m])}>
                  {t(STOP_LABEL[m])}
                </option>
              ))}
            </select>
            {(stop.mode === 'pct' || stop.mode === 'price') && stopValue(70)}
            {stop.mode === 'pct' && <span className="oc-label">%</span>}
            {(stop.mode === 'atr' || stop.mode === 'chandelier') && (
              <>
                {stopValue(46)}
                <span className="oc-label">{t('riskStopAtrOf')}</span>
                {stopLength()}
                <span className="oc-label">{t('ruleBars')}</span>
              </>
            )}
            {stop.mode === 'swing' && (
              <>
                <span className="oc-label">{t('riskStopSwingOf')}</span>
                {stopLength()}
                <span className="oc-label">{t('riskStopSwingBuffer')}</span>
                {stopValue(46)}
                <span className="oc-label">%</span>
              </>
            )}
            {targets.on && (
              <label className="risk-check" title={t('riskBreakevenTip')}>
                <input
                  type="checkbox"
                  checked={stop.breakeven}
                  onChange={(e) => setStop({ breakeven: e.target.checked })}
                />
                {t('riskBreakeven')}
              </label>
            )}
          </>
        )}
      </div>

      {/* take profit in steps */}
      <div className="risk-row">
        {toggle(
          targets.on,
          (on) => setTargets(targets.levels.length ? targets.levels : [newTarget()], on),
          'riskTargets',
          'riskTargetsTip'
        )}
      </div>
      {targets.on && (
        <div className="risk-sub">
          {targets.levels.map((l, i) => (
            <div className="risk-row" key={i}>
              <span className="risk-name">{t('riskTargetN').replace('{n}', String(i + 1))}</span>
              <select
                className="tf-select"
                value={l.mode}
                title={t(TARGET_TIP[l.mode])}
                onChange={(e) => {
                  const mode = e.target.value as TargetMode
                  setLevel(i, { mode, ...TARGET_DEFAULTS[mode] })
                }}
              >
                {TARGET_MODES.map((m) => (
                  <option key={m} value={m} title={t(TARGET_TIP[m])}>
                    {t(TARGET_LABEL[m])}
                  </option>
                ))}
              </select>
              {l.mode === 'swing' ? (
                <>
                  <span className="oc-label">#</span>
                  {numberInput(
                    l.pct,
                    (v) => setLevel(i, { pct: Math.max(1, Math.min(10, Math.round(v))) }),
                    34
                  )}
                  <span className="oc-label">{t('riskTgtSwingIn')}</span>
                  {numberInput(l.length, (v) => setLevel(i, { length: clampLength(v) }), 44)}
                  <span className="oc-label">{t('ruleBars')}</span>
                </>
              ) : (
                <>
                  {numberInput(l.pct, (v) => setLevel(i, { pct: Math.max(0.01, v) }), 54)}
                  <span className="oc-label">
                    {t(
                      l.mode === 'pct'
                        ? 'riskFromAvg'
                        : l.mode === 'r'
                          ? 'riskTgtRUnit'
                          : 'riskStopAtrOf'
                    )}
                  </span>
                  {l.mode === 'atr' && (
                    <>
                      {numberInput(l.length, (v) => setLevel(i, { length: clampLength(v) }), 40)}
                      <span className="oc-label">{t('ruleBars')}</span>
                    </>
                  )}
                </>
              )}
              <span className="oc-label" title={t('riskSellTip')}>
                {t('riskSell')}
              </span>
              {numberInput(l.sell, (v) => setLevel(i, { sell: Math.max(1, Math.min(100, v)) }), 46)}
              <span className="oc-label">{t('riskOfPosition')}</span>
              {l.mode === 'r' && !stop.on && (
                <span className="wl-hint small down">{t('riskTgtRNoStop')}</span>
              )}
              {targets.levels.length > 1 &&
                removeBtn(
                  () => setTargets(targets.levels.filter((_, k) => k !== i)),
                  'riskRemoveTarget'
                )}
            </div>
          ))}
          <div className="risk-row">
            <button
              className="pill"
              disabled={targets.levels.length >= MAX_TARGETS}
              onClick={() => {
                const last = targets.levels[targets.levels.length - 1]
                const mode = last?.mode ?? 'pct'
                setTargets([
                  ...targets.levels,
                  newTarget(
                    (last?.pct ?? 0) + TARGET_STEP[mode],
                    Math.max(1, 100 - sold),
                    mode,
                    last?.length ?? TARGET_DEFAULTS[mode].length
                  )
                ])
              }}
            >
              + {t('riskAddTarget')}
            </button>
            <span className={'wl-hint small' + (sold > 100 ? ' down' : '')}>
              {sold >= 100
                ? t(sold > 100 ? 'riskSoldOver' : 'riskSoldAll')
                : t('riskSoldRest').replace('{n}', String(Math.round(100 - sold)))}
            </span>
          </div>
        </div>
      )}

      {/* scale in: the trade bought in parts */}
      <div className="risk-row">
        {toggle(
          scaleIn.on,
          (on) => setScale({ on, steps: scaleIn.steps.length ? scaleIn.steps : [newScaleStep()] }),
          'riskScale',
          'riskScaleTip'
        )}
      </div>
      {scaleIn.on && (
        <div className="risk-sub">
          <div className="risk-row">
            <span className="risk-name">{t('riskPartN').replace('{n}', '1')}</span>
            {numberInput(scaleIn.first, (v) => setScale({ first: clampWeight(v) }), 40)}
            <span className="oc-label">{t('riskParts')}</span>
            <span className="oc-label">{t('riskOnEntry')}</span>
          </div>
          {scaleIn.steps.map((st, i) => {
            const row = (
              <div className="risk-row">
                <span className="risk-name">{t('riskPartN').replace('{n}', String(i + 2))}</span>
                {numberInput(st.weight, (v) => setStep(i, { weight: clampWeight(v) }), 40)}
                <span className="oc-label">{t('riskParts')}</span>
                <span className="oc-label">{t('riskWhen')}</span>
                <select
                  className="tf-select"
                  value={st.trigger}
                  title={t(TRIGGER_TIP[st.trigger])}
                  onChange={(e) => {
                    const trigger = e.target.value as StepTrigger
                    // a move starts from its own sensible number; a price or conditions keep theirs
                    setStep(
                      i,
                      stepHasSide(trigger)
                        ? { trigger, value: STEP_DEFAULTS[trigger as keyof typeof STEP_DEFAULTS] }
                        : { trigger }
                    )
                  }}
                >
                  {STEP_TRIGGERS.map((tr) => (
                    <option key={tr} value={tr} title={t(TRIGGER_TIP[tr])}>
                      {t(TRIGGER_LABEL[tr])}
                    </option>
                  ))}
                </select>
                {st.trigger !== 'rules' &&
                  numberInput(
                    st.value,
                    (v) => setStep(i, { value: Math.max(0, v) }),
                    st.trigger === 'price' ? 70 : 46
                  )}
                {st.trigger === 'move' && <span className="oc-label">%</span>}
                {st.trigger === 'r' && <span className="oc-label">R</span>}
                {st.trigger === 'atr' && (
                  <>
                    <span className="oc-label">{t('riskStopAtrOf')}</span>
                    {numberInput(
                      st.length,
                      (v) =>
                        setStep(i, {
                          length: Math.max(1, Math.min(STOP_LENGTH_MAX, Math.round(v)))
                        }),
                      40
                    )}
                    <span className="oc-label">{t('ruleBars')}</span>
                  </>
                )}
                {stepHasSide(st.trigger) && (
                  <select
                    className="tf-select"
                    value={st.favour ? 'favour' : 'against'}
                    title={t('riskDirTip')}
                    onChange={(e) => setStep(i, { favour: e.target.value === 'favour' })}
                  >
                    <option value="against">{t(DIR_LABEL[side][0])}</option>
                    <option value="favour">{t(DIR_LABEL[side][1])}</option>
                  </select>
                )}
                {st.trigger !== 'rules' && (
                  <label className="risk-check" title={t('riskWithRulesTip')}>
                    <input
                      type="checkbox"
                      checked={st.withRules}
                      onChange={(e) => setStep(i, { withRules: e.target.checked })}
                    />
                    {t('riskWithRules')}
                  </label>
                )}
                {st.trigger === 'r' && !stop.on && (
                  <span className="wl-hint small down">{t('riskTgtRNoStop')}</span>
                )}
                {removeBtn(
                  () => setScale({ steps: scaleIn.steps.filter((_, k) => k !== i) }),
                  'riskRemovePart'
                )}
              </div>
            )
            // a step at or beyond the stop (both counted from the first entry) can never be bought
            const stopAt = {
              move: stop.mode === 'pct' ? stop.value : Infinity,
              atr: stop.mode === 'atr' && stop.length === st.length ? stop.value : Infinity,
              r: 1
            }
            const pastStop =
              stop.on && stepHasSide(st.trigger) && !st.favour
                ? st.value >= stopAt[st.trigger as keyof typeof stopAt]
                : false
            return (
              <div className="risk-step" key={i}>
                {row}
                {pastStop && <div className="wl-hint small down">{t('riskPastStop')}</div>}
                {(st.trigger === 'rules' || st.withRules) &&
                  groupBlock(
                    <b>{t('riskStepConds').replace('{n}', String(i + 2))}</b>,
                    st.group,
                    (patch) => setStep(i, { group: { ...st.group, ...patch } }),
                    t('riskStepEmpty')
                  )}
              </div>
            )
          })}
          <div className="risk-row">
            <button
              className="pill"
              disabled={scaleIn.steps.length >= MAX_SCALE_STEPS}
              onClick={() => {
                // the next part repeats the last one's trigger, one notch further
                const last = scaleIn.steps[scaleIn.steps.length - 1]
                const base = newScaleStep(Math.max(1, 100 - weights), 5)
                const next =
                  last && stepHasSide(last.trigger)
                    ? {
                        ...base,
                        trigger: last.trigger,
                        favour: last.favour,
                        length: last.length,
                        value:
                          last.value + STEP_DEFAULTS[last.trigger as keyof typeof STEP_DEFAULTS]
                      }
                    : base
                setScale({ steps: [...scaleIn.steps, next] })
              }}
            >
              + {t('riskAddPart')}
            </button>
            <span className={'wl-hint small' + (weights !== 100 ? ' down' : '')}>
              {t(weights < 100 ? 'riskTotalUnder' : weights > 100 ? 'riskTotalOver' : 'riskTotal')
                .split('{n}')
                .join(String(weights))}
            </span>
          </div>
        </div>
      )}

      {/* the size of each entry: smaller when the market moves a lot */}
      <div className="risk-row">
        {toggle(volatility.on, (on) => setVol({ on }), 'riskVol', 'riskVolTip')}
        {volatility.on && (
          <>
            <span className="oc-label" title={t('riskVolTargetTip')}>
              {t('riskVolTarget')}
            </span>
            {numberInput(
              volatility.target,
              (v) => setVol({ target: Math.max(1, Math.min(VOL_TARGET_MAX, v)) }),
              50
            )}
            <span className="oc-label">{t('riskVolOver')}</span>
            {numberInput(
              volatility.length,
              (v) =>
                setVol({
                  length: Math.max(VOL_LENGTH_MIN, Math.min(VOL_LENGTH_MAX, Math.round(v)))
                }),
              40
            )}
            <span className="oc-label">{t('riskVolBars')}</span>
          </>
        )}
      </div>
    </div>
  )
}
