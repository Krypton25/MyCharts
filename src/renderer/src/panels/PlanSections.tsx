import InfoDot from '../components/InfoDot'
import { t } from '../i18n'
import type { PlanLine } from '../lib/planLines'
import { SECTION_TEXT } from '../lib/planText'
import { usePref } from '../lib/usePref'
import type { SavedLine } from '../../../shared/planCheck'
import {
  PLAN_SECTIONS,
  tally,
  type ManualId,
  type PlanSection
} from '../../../shared/planConfluence'

const COUNTS = [
  ['good', '✓', 'pcCountGood'],
  ['fair', '–', 'pcCountFair'],
  ['poor', '✕', 'pcCountPoor'],
  ['na', '?', 'pcCountNa']
] as const

// "✓ 5  – 3  ✕ 2  ☑ 1/2": lines with the plan, neutral, against it, and those ticked by hand
function Count({ lines }: { lines: SavedLine[] }): React.JSX.Element {
  const n = tally(lines)
  return (
    <span className="pc-count">
      {COUNTS.filter(([id]) => n[id] > 0).map(([id, mark, text]) => (
        <span
          key={id}
          className={id}
          title={t(text).replace('{n}', String(n[id]))}
          aria-label={t(text).replace('{n}', String(n[id]))}
        >
          {mark} {n[id]}
        </span>
      ))}
      {n.manual > 0 && (
        <span
          title={t('pcCountTicked')
            .replace('{n}', String(n.ticked))
            .replace('{total}', String(n.manual))}
        >
          ☑ {n.ticked}/{n.manual}
        </span>
      )}
    </span>
  )
}

function Line({
  line,
  onTick
}: {
  line: PlanLine
  onTick: (id: ManualId) => void
}): React.JSX.Element {
  const { manual } = line
  if (manual)
    return (
      <div className={'pc-line manual ' + line.status}>
        <label className="al-check">
          <input type="checkbox" checked={line.ticked === true} onChange={() => onTick(manual)} />
          {line.label}
        </label>
      </div>
    )
  return (
    <div className={`pc-line ${line.graded ? '' : 'counted '}${line.status}`}>
      <div className="pc-line-head">
        <span className="pc-label">
          {line.label}
          {line.tip && <InfoDot text={line.tip} />}
        </span>
        <span className="pc-points">{line.mark}</span>
      </div>
      <div className="pc-why">{line.why}</div>
      {line.fix && <div className="pc-fix">→ {line.fix}</div>}
    </div>
  )
}

// The lines of the Plan check by section. The folded sections are remembered; their count stays in sight.
function PlanSections({
  lines,
  onTick
}: {
  lines: PlanLine[]
  onTick: (id: ManualId) => void
}): React.JSX.Element {
  const [raw, setRaw] = usePref<unknown>('planCheckFolded', [])
  const folded = PLAN_SECTIONS.filter((s) => Array.isArray(raw) && raw.includes(s))
  const toggle = (s: PlanSection): void =>
    setRaw(folded.includes(s) ? folded.filter((x) => x !== s) : [...folded, s])
  return (
    <>
      {PLAN_SECTIONS.map((s) => {
        const own = lines.filter((l) => l.section === s)
        const open = !folded.includes(s)
        return (
          <div key={s} className="pc-section">
            <button
              type="button"
              className="pc-section-head"
              aria-expanded={open}
              onClick={() => toggle(s)}
            >
              <span>
                {open ? '▾' : '▸'} {t(SECTION_TEXT[s])}
              </span>
              <Count lines={own} />
            </button>
            {open && own.map((l) => <Line key={l.key} line={l} onTick={onTick} />)}
          </div>
        )
      })}
    </>
  )
}

const LineList = ({ lines }: { lines: SavedLine[] }): React.JSX.Element => (
  <ul className="j-plan">
    {lines.map((l) => (
      <li key={l.label} className={l.status}>
        {l.ticked === undefined ? `${l.label}: ${l.why}` : `${l.ticked ? '☑' : '☐'} ${l.label}`}
      </li>
    ))}
  </ul>
)

// The lines of a plan saved in the Journal, folded by section. A plan saved before the sections is a plain list.
export function SavedPlanLines({ lines }: { lines: SavedLine[] }): React.JSX.Element {
  const loose = lines.filter((l) => !l.section)
  return (
    <>
      {loose.length > 0 && <LineList lines={loose} />}
      {PLAN_SECTIONS.map((s) => {
        const own = lines.filter((l) => l.section === s)
        return own.length === 0 ? null : (
          <details key={s} className="j-plan-sec">
            <summary>
              {t(SECTION_TEXT[s])} <Count lines={own} />
            </summary>
            <LineList lines={own} />
          </details>
        )
      })}
    </>
  )
}

export default PlanSections
