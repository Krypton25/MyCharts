import { Fragment, useCallback, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { BackIcon } from '../components/Icons'
import Calculator from '../education/Calculators'
import { TABS } from '../education/content'
import { FIGURES } from '../education/figures'
import { GLOSSARY, TERM_IDS, type Place, type TermId } from '../education/glossary'
import { partNaming, type PartId } from '../education/links'
import type { Concept, Difficulty, EduLevel, EduTabId } from '../education/types'
import { t, type TextKey } from '../i18n'
import { useAppearance } from '../lib/appearance'
import { usePref } from '../lib/usePref'
import type { PanelProps } from './registry'

// Trading Education: lessons in tabs, one card per concept. The content is data (education/content), the drawings
// are React components (education/figures): nothing here is fetched and nothing depends on the chart.

const LEVELS: readonly { id: EduLevel; label: TextKey; short: TextKey; tip: TextKey }[] = [
  { id: 'beginner', label: 'eduBeginner', short: 'eduBeginnerShort', tip: 'eduBeginnerTip' },
  {
    id: 'intermediate',
    label: 'eduIntermediate',
    short: 'eduIntermediateShort',
    tip: 'eduIntermediateTip'
  },
  { id: 'advanced', label: 'eduAdvanced', short: 'eduAdvancedShort', tip: 'eduAdvancedTip' }
]
const RANK: Record<EduLevel | Difficulty, number> = {
  beginner: 0,
  intermediate: 1,
  advanced: 2,
  Beginner: 0,
  Intermediate: 1,
  Advanced: 2
}

// Advanced gives the depth of every card, a lower level only that of the easier cards
const hasDepth = (c: Concept, level: EduLevel): boolean =>
  level === 'advanced' || RANK[level] > RANK[c.difficulty]

// Brings a card to the top of the panel, further down when the part asked for would stay out of view, and lights the
// place up for a moment
function reveal(box: HTMLElement | null, id: string, part?: PartId): void {
  const card = box?.querySelector<HTMLElement>(`[data-concept="${id}"]`)
  if (!box || !card) return
  const line = part ? card.querySelector<HTMLElement>(`[data-part="${part}"]`) : null
  const fold = line?.closest('details')
  if (fold) fold.open = true
  card.scrollIntoView({ block: 'start' })
  if (line && line.getBoundingClientRect().bottom > box.getBoundingClientRect().bottom)
    line.scrollIntoView({ block: 'center' })
  const lit = line ?? card
  lit.animate(
    [
      { boxShadow: 'inset 0 0 0 2px var(--accent)' },
      { boxShadow: 'inset 0 0 0 2px var(--accent)', offset: 0.6 },
      { boxShadow: 'inset 0 0 0 2px transparent' }
    ],
    2000
  )
}

export default function EducationPanel({
  headerSlot
}: Pick<PanelProps, 'headerSlot'>): React.JSX.Element {
  const [savedLevel, setLevel] = usePref<unknown>('eduLevel', 'beginner')
  const [savedTab, setTab] = usePref<unknown>('eduTab', TABS[0].id)
  const level = LEVELS.find((x) => x.id === savedLevel)?.id ?? 'beginner'
  const tab = TABS.find((x) => x.id === savedTab) ?? TABS[0]
  const [topics, setTopics] = useState<Partial<Record<EduTabId, string>>>({}) // last topic read in each tab
  const [term, setTerm] = useState<TermId | 'list' | null>(null) // glossary: closed, open, or open on a term
  const [query, setQuery] = useState('') // a search opens the glossary by itself
  const [target, setTarget] = useState<{ card: string; part?: PartId } | null>(null) // card a glossary link leads to
  const { upColor, downColor } = useAppearance()
  const scroll = useRef<HTMLDivElement>(null)
  const lessonTop = useRef(0) // where the lesson was left when the glossary opened

  const index = Math.max(
    0,
    tab.topics.findIndex((x) => x.id === topics[tab.id])
  )
  const topic = tab.topics[index]
  // the card of a glossary link shows whatever the level
  const shown = topic.concepts.filter(
    (c) => RANK[c.difficulty] <= RANK[level] || c.id === target?.card
  )
  const hidden = topic.concepts.filter((c) => !shown.includes(c))
  const nextLevel = LEVELS.find((l) => hidden.some((c) => RANK[c.difficulty] === RANK[l.id]))
  const glossaryOpen = term !== null || query.trim() !== ''

  const closeGlossary = useCallback((): void => {
    setTerm(null)
    setQuery('')
  }, [])

  const openTopic = useCallback(
    (tabId: EduTabId, topicId?: string, card?: string, part?: PartId): void => {
      lessonTop.current = 0
      setTab(tabId)
      if (topicId) setTopics((old) => ({ ...old, [tabId]: topicId }))
      setTarget(card ? { card, part } : null)
      closeGlossary()
    },
    [setTab, closeGlossary]
  )

  const keepPlace = (): void => {
    if (!glossaryOpen) lessonTop.current = scroll.current?.scrollTop ?? 0
  }
  const openGlossary = (at: TermId | 'list'): void => {
    keepPlace()
    setQuery('')
    setTerm(at)
  }
  const search = (text: string): void => {
    keepPlace()
    setQuery(text)
  }

  // another lesson starts at its top; back from the glossary, the lesson is where it was left
  useLayoutEffect(() => {
    if (!glossaryOpen) scroll.current?.scrollTo(0, lessonTop.current)
  }, [tab.id, topic.id, glossaryOpen])

  useLayoutEffect(() => {
    if (target) reveal(scroll.current, target.card, target.part)
  }, [target])

  const style = useMemo(
    () => ({ '--edu-up': upColor, '--edu-down': downColor }) as React.CSSProperties,
    [upColor, downColor]
  )

  const levels = (
    <div className="edu-levels">
      <div className="pane-tabs">
        {LEVELS.map((l) => (
          <button
            key={l.id}
            className={'pane-tab' + (l.id === level ? ' on' : '')}
            aria-pressed={l.id === level}
            aria-label={t(l.label)}
            title={`${t(l.label)}: ${t(l.tip)}`}
            onClick={() => setLevel(l.id)}
          >
            <span className="long">{t(l.label)}</span>
            <span className="short">{t(l.short)}</span>
          </button>
        ))}
      </div>
    </div>
  )

  return (
    <div className="edu" style={style}>
      {headerSlot ? createPortal(levels, headerSlot) : levels}
      <div className="edu-tabs" role="tablist">
        {TABS.map((x) => (
          <button
            key={x.id}
            role="tab"
            aria-selected={x.id === tab.id}
            className={(x.id === tab.id ? 'on' : '') + (x.main ? ' main' : '')}
            onClick={() => openTopic(x.id)}
          >
            {x.title}
          </button>
        ))}
      </div>
      <div className="edu-bar">
        <button
          className={'pill' + (glossaryOpen ? ' on' : '')}
          aria-pressed={glossaryOpen}
          title={t(glossaryOpen ? 'eduBack' : 'eduGlossaryTip')}
          onClick={() => (glossaryOpen ? closeGlossary() : openGlossary('list'))}
        >
          {t('eduGlossary')}
        </button>
        <input
          className="wl-input"
          type="search"
          placeholder={t('eduGlossarySearch')}
          aria-label={t('eduGlossarySearch')}
          value={query}
          onChange={(e) => search(e.target.value)}
        />
        {glossaryOpen && (
          <button
            className="icon-btn"
            title={t('eduBack')}
            aria-label={t('eduBack')}
            onClick={closeGlossary}
          >
            <BackIcon />
          </button>
        )}
      </div>
      {!glossaryOpen && (
        <div className="edu-topics">
          {tab.topics.map((x) => (
            <button
              key={x.id}
              className={'pill' + (x.id === topic.id ? ' on' : '')}
              aria-pressed={x.id === topic.id}
              onClick={() => openTopic(tab.id, x.id)}
            >
              {x.title}
            </button>
          ))}
        </div>
      )}
      <div className="edu-scroll" ref={scroll}>
        {glossaryOpen ? (
          <GlossaryView term={term === 'list' ? null : term} query={query} onOpen={openTopic} />
        ) : (
          <>
            <TopicIndex
              key={`${tab.id}/${topic.id}`}
              concepts={shown}
              onPick={(id) => reveal(scroll.current, id)}
            />
            {shown.map((c, i) => (
              <Fragment key={`${tab.id}/${topic.id}/${c.id}`}>
                {c.group && c.group !== shown[i - 1]?.group && (
                  <h2 className="edu-group">{c.group}</h2>
                )}
                <ConceptCard concept={c} level={level} onTerm={openGlossary} />
              </Fragment>
            ))}
            {nextLevel && (
              <div className="edu-hidden">
                <span>
                  {hidden.length} {t(hidden.length === 1 ? 'eduHiddenOne' : 'eduHiddenMany')}
                </span>
                <button className="pill" onClick={() => setLevel(nextLevel.id)}>
                  {t('eduShowLevel').replace('{level}', t(nextLevel.label))}
                </button>
              </div>
            )}
            <div className="edu-nav">
              {index > 0 && (
                <button
                  className="pill"
                  onClick={() => openTopic(tab.id, tab.topics[index - 1].id)}
                >
                  {t('eduPrevious')}: {tab.topics[index - 1].title}
                </button>
              )}
              {index < tab.topics.length - 1 && (
                <button
                  className="pill next"
                  onClick={() => openTopic(tab.id, tab.topics[index + 1].id)}
                >
                  {t('eduNext')}: {tab.topics[index + 1].title}
                </button>
              )}
            </div>
          </>
        )}
        <p className="edu-disclaimer">{t('eduDisclaimer')}</p>
      </div>
    </div>
  )
}

// Names of the cards by group, for the topics that have groups
function TopicIndex({
  concepts,
  onPick
}: {
  concepts: readonly Concept[]
  onPick: (id: string) => void
}): React.JSX.Element | null {
  const groups = [...new Set(concepts.flatMap((c) => c.group ?? []))]
  if (groups.length === 0) return null
  return (
    <details className="edu-fold edu-index">
      <summary>
        {t('eduContents')} ({concepts.length})
      </summary>
      {groups.map((group) => (
        <div key={group}>
          <span className="edu-part">{group}</span>
          <div className="edu-terms">
            {concepts
              .filter((c) => c.group === group)
              .map((c) => (
                <button key={c.id} onClick={() => onPick(c.id)}>
                  {c.title}
                </button>
              ))}
          </div>
        </div>
      ))}
    </details>
  )
}

function ConceptCard({
  concept: c,
  level,
  onTerm
}: {
  concept: Concept
  level: EduLevel
  onTerm: (id: TermId) => void
}): React.JSX.Element {
  return (
    <article className="edu-card" data-concept={c.id}>
      <header>
        <h3>{c.title}</h3>
        <span className={`edu-level ${c.difficulty.toLowerCase()}`}>{c.difficulty}</span>
      </header>
      <p data-part="definition">{c.definition}</p>
      {c.figures?.map((id) => {
        const Figure = FIGURES[id]
        return (
          <figure key={id} data-figure={id}>
            <Figure />
            <figcaption>{t('eduIllustration')}</figcaption>
          </figure>
        )
      })}
      {c.traits && (
        <dl className="edu-traits">
          {(
            [
              ['eduSpot', 'spot'],
              ['eduContext', 'context'],
              ['eduLimits', 'limits']
            ] as const
          ).map(([label, id]) => (
            <div key={id} data-part={`traits/${id}`}>
              <dt className="edu-part">{t(label)}</dt>
              <dd>{c.traits?.[id]}</dd>
            </div>
          ))}
        </dl>
      )}
      {c.detected !== undefined && (
        <span
          className={'edu-detected' + (c.detected ? ' yes' : '')}
          title={c.detected ? t('eduDetectedTip') : undefined}
        >
          {t(c.detected ? 'eduDetected' : 'eduNotDetected')}
        </span>
      )}
      {c.points && (
        <ul>
          {c.points.map((p, i) => (
            <li key={p} data-part={`points/${i}`}>
              {p}
            </li>
          ))}
        </ul>
      )}
      {c.steps && (
        <ol>
          {c.steps.map((p, i) => (
            <li key={p} data-part={`steps/${i}`}>
              {p}
            </li>
          ))}
        </ol>
      )}
      {c.table && (
        <div className="edu-table">
          <table>
            <thead>
              <tr>
                {c.table.head.map((h) => (
                  <th key={h}>{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {c.table.rows.map((row, r) => (
                <tr key={row.join('|')} data-part={`table/${r}`}>
                  {row.map((cell, i) => (
                    <td key={i}>{cell}</td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {c.formula && (
        <details className="edu-fold edu-formula">
          <summary>{t('eduFormula')}</summary>
          <code data-part="rule">{c.formula.rule}</code>
          {c.formula.where && (
            <>
              <span className="edu-part">{t('eduWhere')}</span>
              <dl className="edu-where">
                {c.formula.where.map(([symbol, meaning], i) => (
                  <div key={symbol} data-part={`where/${i}`}>
                    <dt>{symbol}</dt>
                    <dd>{meaning}</dd>
                  </div>
                ))}
              </dl>
            </>
          )}
          {c.formula.example && (
            <p>
              <span className="edu-part">{t('eduExample')}</span> {c.formula.example}
            </p>
          )}
        </details>
      )}
      {c.calc && <Calculator id={c.calc} />}
      {c.depth && hasDepth(c, level) && (
        <div className="edu-deeper">
          <span className="edu-part">{t('eduDeeper')}</span>
          {c.depth.map((p) => (
            <p key={p}>{p}</p>
          ))}
        </div>
      )}
      {c.takeaway && (
        <div className="edu-note takeaway" data-part="takeaway">
          <span className="edu-part">{t('eduTakeaway')}</span>
          <p>{c.takeaway}</p>
        </div>
      )}
      {c.mistake && (
        <div className="edu-note mistake" data-part="mistake">
          <span className="edu-part">{t('eduMistake')}</span>
          <p>{c.mistake}</p>
        </div>
      )}
      {c.terms && (
        <div className="edu-terms">
          {c.terms.map((id) => (
            <button key={id} title={GLOSSARY[id].text} onClick={() => onTerm(id)}>
              {GLOSSARY[id].name}
            </button>
          ))}
        </div>
      )}
    </article>
  )
}

function GlossaryView({
  term,
  query,
  onOpen
}: {
  term: TermId | null // shown in the middle of the panel
  query: string
  onOpen: (tab: EduTabId, topic: string, card: string, part?: PartId) => void
}): React.JSX.Element {
  const top = useRef<HTMLDivElement>(null)
  const picked = useRef<HTMLDivElement>(null)
  const q = query.trim().toLowerCase()
  useLayoutEffect(() => {
    if (picked.current && !q) picked.current.scrollIntoView({ block: 'center' })
    else top.current?.scrollIntoView({ block: 'start' })
  }, [term, q])
  const inName = (id: TermId): boolean => GLOSSARY[id].name.toLowerCase().includes(q)
  // the terms whose name matches come before those that only mention the words
  const found = q
    ? [
        ...TERM_IDS.filter(inName),
        ...TERM_IDS.filter((id) => !inName(id) && GLOSSARY[id].text.toLowerCase().includes(q))
      ]
    : TERM_IDS
  return (
    <div className="edu-glossary" ref={top}>
      {found.length === 0 && <div className="pane-empty">{t('eduGlossaryNone')}</div>}
      {found.map((id) => {
        const { name, text, at } = GLOSSARY[id]
        return (
          <div
            key={id}
            ref={id === term ? picked : undefined}
            className={'edu-term' + (id === term ? ' on' : '')}
          >
            <b>{name}</b>
            <p>{text}</p>
            <div className="edu-terms">
              {at.map((place) => {
                const lesson = lessonAt(place)
                return (
                  lesson && (
                    <button
                      key={place.join('/')}
                      title={`${t('eduOpenLesson')}: ${lesson.where}`}
                      onClick={() => {
                        const part = partNaming(lesson.card, name)
                        onOpen(...place, part && part !== 'title' ? part : undefined)
                      }}
                    >
                      {lesson.card.title}
                    </button>
                  )
                )
              })}
            </div>
          </div>
        )
      })}
    </div>
  )
}

function lessonAt([tabId, topicId, cardId]: Place): { card: Concept; where: string } | null {
  const tab = TABS.find((x) => x.id === tabId)
  const topic = tab?.topics.find((x) => x.id === topicId)
  const card = topic?.concepts.find((x) => x.id === cardId)
  return card ? { card, where: `${tab?.title} > ${topic?.title}` } : null
}
