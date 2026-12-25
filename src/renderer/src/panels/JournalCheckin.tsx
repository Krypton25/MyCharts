import { useState } from 'react'
import InfoDot from '../components/InfoDot'
import { askConfirm } from '../components/ConfirmHost'
import { t } from '../i18n'
import {
  DEFAULT_RULES,
  MAX_RULES,
  MAX_RULE_LENGTH,
  RATINGS,
  isBlank,
  rate,
  readiness,
  readinessLevel,
  sanitizeCheckin,
  toggleRule,
  type Checkin,
  type CheckinRule,
  type Rating
} from '../../../shared/checkin'
import { newId } from '../../../shared/newId'

const RATING_TEXT = {
  mood: ['jcMood', 'jcMoodTip'],
  focus: ['jcFocus', 'jcFocusTip'],
  stress: ['jcStress', 'jcStressTip'],
  clarity: ['jcClarity', 'jcClarityTip']
} as const satisfies Record<Rating, readonly [string, string]>

const LEVEL_TEXT = { good: 'jcGood', fair: 'jcFair', low: 'jcLow' } as const

// "82 · Ready", in the colour of the level
export function ReadinessBadge({ score }: { score: number }): React.JSX.Element {
  const level = readinessLevel(score)
  return (
    <b className={'jc-badge ' + level} title={t('jcReadiness')}>
      {score} · {t(LEVEL_TEXT[level])}
    </b>
  )
}

const newRuleId = (): string => `r${newId()}`

function RuleEditor({
  rules,
  onChange,
  onDone
}: {
  rules: CheckinRule[]
  onChange: (rules: CheckinRule[]) => void
  onDone: () => void
}): React.JSX.Element {
  const [extra, setExtra] = useState('')
  const add = (): void => {
    const text = extra.trim()
    if (text !== '' && rules.length < MAX_RULES) onChange([...rules, { id: newRuleId(), text }])
    setExtra('')
  }
  const rename = (id: string, text: string): void => {
    const clean = text.trim()
    onChange(
      clean === ''
        ? rules.filter((r) => r.id !== id)
        : rules.map((r) => (r.id === id ? { ...r, text: clean } : r))
    )
  }
  return (
    <div className="jc-rules">
      {rules.map((r) => (
        <div key={r.id + r.text} className="jc-rule-edit">
          <input
            className="st-input"
            defaultValue={r.text}
            maxLength={MAX_RULE_LENGTH}
            onBlur={(e) => e.target.value.trim() !== r.text && rename(r.id, e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') e.currentTarget.blur()
            }}
          />
          <button
            className="link-btn"
            title={t('jcRuleRemove')}
            onClick={() => onChange(rules.filter((x) => x.id !== r.id))}
          >
            ✕
          </button>
        </div>
      ))}
      {rules.length < MAX_RULES && (
        <input
          className="st-input"
          value={extra}
          maxLength={MAX_RULE_LENGTH}
          placeholder={t('jcRuleAdd')}
          onChange={(e) => setExtra(e.target.value)}
          onBlur={add}
          onKeyDown={(e) => {
            if (e.key === 'Enter') add()
          }}
        />
      )}
      <div className="notes-actions">
        <button className="pill on" onClick={onDone}>
          {t('jcRulesDone')}
        </button>
        <button
          className="pill"
          onClick={() =>
            void askConfirm(t('jcRulesResetConfirm')).then((ok) => ok && onChange(DEFAULT_RULES))
          }
        >
          {t('jcRulesReset')}
        </button>
      </div>
    </div>
  )
}

// The check-in of an entry, to read: the score, then the ratings and the rules on a click
export function CheckinView({ saved }: { saved: Checkin }): React.JSX.Element | null {
  const checkin = sanitizeCheckin(saved)
  const score = readiness(checkin ?? undefined)
  if (!checkin || score === null) return null
  const given = RATINGS.filter((id) => checkin.ratings[id] !== undefined)
  return (
    <details className="jc-view">
      <summary>
        {t('jcTitle')} <ReadinessBadge score={score} />
      </summary>
      {given.length > 0 && (
        <div>
          {given.map((id) => `${t(RATING_TEXT[id][0])} ${checkin.ratings[id]}/5`).join(' · ')}
        </div>
      )}
      <ul className="jc-day-rules">
        {checkin.rules.map((r) => (
          <li key={r.id} className={r.done ? '' : 'missed'}>
            {r.done ? '✓' : '–'} {r.text}
          </li>
        ))}
      </ul>
    </details>
  )
}

// Check-in section of the entry form, always shown and optional: it is saved with the entry
function JournalCheckin({
  checkin,
  onChange,
  onClear,
  rules,
  onRules
}: {
  checkin: Checkin
  onChange: (checkin: Checkin) => void
  onClear: () => void
  rules: CheckinRule[]
  onRules: ((rules: CheckinRule[]) => void) | null // null: the rules cannot be edited from here
}): React.JSX.Element {
  const [editing, setEditing] = useState(false)
  const score = readiness(checkin)
  return (
    <div className="jc-form">
      <div className="jc-head">
        <span>
          <span className="oc-label">{t('jcOptional')}</span>{' '}
          {score !== null && <ReadinessBadge score={score} />}
        </span>
        <span className="jc-head-right">
          {!isBlank(checkin) && (
            <button type="button" className="link-btn" onClick={onClear}>
              {t('jcClear')}
            </button>
          )}
          {!editing && onRules && (
            <button type="button" className="link-btn" onClick={() => setEditing(true)}>
              {t('jcEditRules')}
            </button>
          )}
          <InfoDot text={[t('jcAbout1'), t('jcAbout2')]} align="right" />
        </span>
      </div>
      {editing && onRules ? (
        <RuleEditor rules={rules} onChange={onRules} onDone={() => setEditing(false)} />
      ) : (
        <div className="jc-rules">
          {checkin.rules.length === 0 && <span className="wl-hint small">{t('jcNoRules')}</span>}
          {checkin.rules.map((r) => (
            <label key={r.id} className="al-check">
              <input
                type="checkbox"
                checked={r.done}
                onChange={() => onChange(toggleRule(checkin, r.id))}
              />
              {r.text}
            </label>
          ))}
        </div>
      )}
      <div className="jc-ratings">
        {RATINGS.map((id) => (
          <div key={id} className="jc-rating" title={t(RATING_TEXT[id][1])}>
            <span className="oc-label">{t(RATING_TEXT[id][0])}</span>
            <span className="jc-scale">
              {[1, 2, 3, 4, 5].map((n) => {
                const on = checkin.ratings[id] === n
                return (
                  <button
                    key={n}
                    type="button"
                    className={'jc-num' + (on ? ' on' : '')}
                    aria-pressed={on}
                    aria-label={`${t(RATING_TEXT[id][0])} ${n}`}
                    onClick={() => onChange(rate(checkin, id, n))}
                  >
                    {n}
                  </button>
                )
              })}
            </span>
          </div>
        ))}
      </div>
    </div>
  )
}

export default JournalCheckin
