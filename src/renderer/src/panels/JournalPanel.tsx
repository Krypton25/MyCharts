import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { usePref } from '../lib/usePref'
import { askConfirm } from '../components/ConfirmHost'
import { symbolLabel } from '../lib/symbolLabel'
import { t } from '../i18n'
import { usePopover } from '../lib/usePopover'
import { dayTitle, useCheckinRules, useToday } from '../lib/useCheckins'
import {
  blankCheckin,
  isBlank,
  sanitizeCheckin,
  withRules,
  type Checkin,
  type CheckinRule
} from '../../../shared/checkin'
import {
  closedResult,
  dayResult,
  isClosed,
  leftToClose,
  type TradeResult
} from '../../../shared/tradeResult'
import JournalCheckin, { CheckinView } from './JournalCheckin'
import JournalCalendar, { type JournalDay } from './JournalCalendar'
import { formatEntryTime, parseNumber } from '../lib/format'
import {
  sanitizeEntries,
  upgradeJournal,
  type EntryKind,
  type JournalEntry
} from '../lib/journalStore'
import {
  EXECUTION_FACES,
  EXECUTION_TIPS,
  KIND_LABEL,
  pnlOf,
  pnlText,
  splitTags,
  summary
} from '../lib/journalText'
import { zoneDay } from '../lib/localeSettings'
import { useDraggable } from '../lib/useDraggable'
import { useEscape } from '../lib/useDismiss'
import Segmented from '../components/Segmented'
import JournalList, { type EntryAction } from './JournalList'
import { asRecord } from '../../../shared/values'
import { onPrefsReset } from '../lib/prefsBus'
import type { PanelProps } from './registry'
import { newId } from '../../../shared/newId'

// Journal: dated entries, either free text or a trade analysis, about one ticker or about the market as a whole.
// A closing entry is linked to its opening entry, so the two can be read side by side afterwards.
// Saved in the profile under 'journal'. The notes and the daily check-ins of the older versions are brought over once.

type Target = 'ticker' | 'market' // the journal a new entry goes to

const MAX_LEN = 20_000
const numOr = (s: string): number | undefined => parseNumber(s) ?? undefined
// Tags offered in the list; the ones already used in the journal are added to them
const TAG_SUGGESTIONS = [
  'breakout',
  'pullback',
  'reversal',
  'trend',
  'range',
  'earnings',
  'news',
  'FOMC',
  'scalp',
  'swing',
  'plan followed',
  'plan broken',
  'FOMO',
  'revenge'
]
// Tags: a drop-down list to tick, plus a field to add new ones
function TagPicker({
  value,
  onChange,
  known
}: {
  value: string
  onChange: (v: string) => void
  known: string[]
}): React.JSX.Element {
  const { open, setOpen, ref, popRef } = usePopover()
  const [extra, setExtra] = useState('')
  const chosen = splitTags(value)
  const all = [...new Set([...TAG_SUGGESTIONS, ...known, ...chosen])]
  const toggle = (tag: string): void =>
    onChange((chosen.includes(tag) ? chosen.filter((c) => c !== tag) : [...chosen, tag]).join(', '))
  const add = (): void => {
    const tag = extra.trim().replace(/,/g, ' ')
    if (tag !== '' && !chosen.includes(tag)) onChange([...chosen, tag].join(', '))
    setExtra('')
  }
  return (
    <div className="j-field wide j-tags" ref={ref}>
      <span className="oc-label">{t('jTags')}</span>
      <button type="button" className="st-input j-tags-btn" onClick={() => setOpen(!open)}>
        {chosen.length === 0 ? (
          <span className="wl-hint small">{t('jTagsTip')}</span>
        ) : (
          chosen.map((c) => `#${c}`).join(' ')
        )}
        <span className="j-tags-caret">▾</span>
      </button>
      {open && (
        <div className="j-tags-pop" ref={popRef}>
          {all.map((tag) => (
            <label key={tag} className="al-check">
              <input type="checkbox" checked={chosen.includes(tag)} onChange={() => toggle(tag)} />{' '}
              {tag}
            </label>
          ))}
          <input
            className="st-input"
            value={extra}
            placeholder={t('jTagAdd')}
            onChange={(e) => setExtra(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') add()
            }}
          />
        </div>
      )}
    </div>
  )
}

const emptyDraft = {
  kind: 'note' as EntryKind,
  text: '',
  side: 'long' as 'long' | 'short',
  price: '',
  size: '',
  stop: '',
  targets: '',
  feeling: '',
  tags: '',
  linkedId: '',
  outcome: '',
  execution: 0, // 0 = not given
  checkin: null as Checkin | null // null = not touched
}
type Draft = typeof emptyDraft

function JournalPanel({ providerId, symbol, openSymbol }: PanelProps): React.JSX.Element {
  const [state, setState] = usePref<unknown>('journal', null)
  // Filters under the search: none on = the whole journal (default view)
  const [filters, setFilters] = useState<{ ticker: boolean; market: boolean }>({
    ticker: false,
    market: false
  })
  const [target, setTarget] = useState<Target>('ticker')
  const [query, setQuery] = useState('')
  const [draft, setDraft] = useState<Draft>(emptyDraft)
  const [editing, setEditing] = useState<string | null>(null)
  const [formOpen, setFormOpen] = useState(false)
  // Why the form was not saved: told until something is changed in it
  const [refused, setRefused] = useState<{ draft: Draft; why: string } | null>(null)
  const [pair, setPair] = useState<{ open: JournalEntry; closes: JournalEntry[] } | null>(null) // side-by-side view
  const checkinRules = useCheckinRules()
  const today = useToday()
  const [calendarOpen, setCalendarOpen] = useState(false)
  const [day, setDay] = useState<string | null>(null) // picked in the calendar: only its entries are listed

  const entries = useMemo(() => sanitizeEntries(state), [state])

  useEffect(() => {
    void upgradeJournal()
    return onPrefsReset(() => void upgradeJournal())
  }, [])

  const saveEntries = (next: JournalEntry[]): void =>
    setState({ ...asRecord(state), entries: next })

  const list = useMemo(() => {
    const q = query.trim().toLowerCase()
    return entries
      .filter((e) => {
        const isTicker = e.symbol === symbol && e.providerId === providerId
        const isMarket = e.symbol === undefined
        if (day !== null && zoneDay(e.at) !== day) return false
        if (
          (filters.ticker || filters.market) &&
          !((filters.ticker && isTicker) || (filters.market && isMarket))
        )
          return false
        if (
          q !== '' &&
          !(
            e.text.toLowerCase().includes(q) ||
            (e.symbol ?? '').toLowerCase().includes(q) ||
            (e.tags ?? '').toLowerCase().includes(q)
          )
        )
          return false
        return true
      })
      .sort((a, b) => b.at - a.at)
  }, [entries, filters, query, day, providerId, symbol])
  // The other filters go when a day is picked: the day shows everything it holds
  const pickDay = (d: string | null): void => {
    setDay(d)
    if (d === null) return
    setQuery('')
    setFilters({ ticker: false, market: false })
  }

  const byId = useMemo(() => new Map(entries.map((e) => [e.id, e])), [entries])
  // What the calendar shows of each day: its entries and the average result of the trades closed then
  const days = useMemo(() => {
    const groups = entries.reduce((m, e) => {
      const k = zoneDay(e.at)
      const d = m.get(k) ?? { entries: 0, closes: [] }
      return m.set(k, {
        entries: d.entries + 1,
        closes: e.kind === 'close' ? [...d.closes, e] : d.closes
      })
    }, new Map<string, { entries: number; closes: JournalEntry[] }>())
    // a trade closed in several parts that day counts once
    const tradesOf = (list: JournalEntry[]): TradeResult[] =>
      [...Map.groupBy(list, (e) => e.linkedId ?? e.id)].map(([id, parts]) =>
        closedResult(byId.get(id === parts[0].id ? '' : id), parts)
      )
    return new Map(
      [...groups].map(([k, d]): [string, JournalDay] => [
        k,
        { entries: d.entries, result: dayResult(tradesOf(d.closes)) }
      ])
    )
  }, [entries, byId])
  const closes = useMemo(
    () =>
      Map.groupBy(
        entries.filter((e) => e.kind === 'close' && e.linkedId).sort((a, b) => a.at - b.at),
        (e) => e.linkedId ?? ''
      ),
    [entries]
  )
  // What a closing entry can be attached to: the trades still open, in part or whole, and its own when it is edited
  const openTrades = useMemo(
    () =>
      entries
        .filter(
          (e) =>
            e.kind === 'open' && (!isClosed(e, closes.get(e.id) ?? []) || e.id === draft.linkedId)
        )
        .sort((a, b) => b.at - a.at),
    [entries, closes, draft.linkedId]
  )

  const knownTags = useMemo(
    () => [...new Set(entries.flatMap((e) => splitTags(e.tags)))],
    [entries]
  )

  // The ticker of the form: the chart's, except for an entry being edited and for the close of a trade, which keep
  // theirs when the chart moves on
  const own = byId.get(editing ?? (draft.kind === 'close' ? draft.linkedId : ''))
  const ticker =
    own?.providerId && own.symbol
      ? { providerId: own.providerId, symbol: own.symbol }
      : { providerId, symbol }

  const save = (): void => {
    const text = draft.text.trim()
    const plan = editing ? byId.get(editing)?.plan : undefined
    const checkin = draft.checkin && !isBlank(draft.checkin) ? draft.checkin : undefined
    if (text === '' && draft.kind === 'note' && !plan && !checkin) return
    // a close takes what the others left of the trade, at most
    const closing = draft.kind === 'close' ? byId.get(draft.linkedId) : undefined
    const left =
      closing &&
      leftToClose(
        closing,
        (closes.get(closing.id) ?? []).filter((e) => e.id !== editing)
      )
    const size = numOr(draft.size) ?? left ?? undefined
    if (closing && typeof left === 'number' && (left === 0 || (size ?? 0) > left * (1 + 1e-9)))
      return setRefused({
        draft,
        why: t('jTooMuch').replace('{n}', String(left)).replace('{m}', String(closing.size))
      })
    const market = target === 'market'
    const base: JournalEntry = {
      id: editing ?? newId(),
      at: editing ? (byId.get(editing)?.at ?? Date.now()) : Date.now(),
      edited: editing ? Date.now() : undefined,
      kind: draft.kind,
      providerId: market ? undefined : ticker.providerId,
      symbol: market ? undefined : ticker.symbol,
      text,
      side: draft.kind === 'note' ? undefined : draft.side,
      price: numOr(draft.price),
      size: draft.kind === 'close' ? size : numOr(draft.size),
      stop: numOr(draft.stop),
      targets: draft.targets.trim() || undefined,
      feeling: draft.feeling.trim() || undefined,
      tags: draft.tags.trim() || undefined,
      plan,
      checkin: checkin && { ...checkin, at: checkin.at || Date.now() },
      linkedId: draft.kind === 'close' && draft.linkedId ? draft.linkedId : undefined,
      outcome: numOr(draft.outcome),
      execution: draft.kind !== 'note' && draft.execution > 0 ? draft.execution : undefined
    }
    saveEntries([base, ...entries.filter((e) => e.id !== base.id)])
    if (day !== null && day !== zoneDay(base.at)) setDay(null) // the new entry is always in sight
    setDraft(emptyDraft)
    setEditing(null)
    setFormOpen(false)
  }

  // An entry written with a check-in keeps the rules of that time: the list is edited from any other one
  const ownRules = editing !== null && byId.get(editing)?.checkin !== undefined
  const changeRules = (rules: CheckinRule[]): void => {
    checkinRules.setRules(rules)
    if (draft.checkin) setDraft({ ...draft, checkin: withRules(draft.checkin, rules) })
  }

  const edit = (e: JournalEntry): void => {
    if (e.symbol && (e.symbol !== symbol || e.providerId !== providerId) && e.providerId)
      openSymbol(e.providerId, e.symbol)
    setTarget(e.symbol === undefined ? 'market' : 'ticker')
    setDraft({
      kind: e.kind,
      text: e.text,
      side: e.side ?? 'long',
      price: e.price?.toString() ?? '',
      size: e.size?.toString() ?? '',
      stop: e.stop?.toString() ?? '',
      targets: e.targets ?? '',
      feeling: e.feeling ?? '',
      tags: e.tags ?? '',
      linkedId: e.linkedId ?? '',
      outcome: e.outcome?.toString() ?? '',
      execution: e.execution ?? 0,
      checkin: sanitizeCheckin(e.checkin)
    })
    setEditing(e.id)
    setFormOpen(true)
  }

  const remove = (e: JournalEntry): void => {
    const paired = entries.some((x) => x.linkedId === e.id) // the close of the trade goes with it
    void askConfirm(t(paired ? 'jDeletePairConfirm' : 'noteDeleteConfirm')).then((ok) => {
      if (!ok) return
      saveEntries(entries.filter((x) => x.id !== e.id && x.linkedId !== e.id))
      if (editing === e.id) {
        setEditing(null)
        setDraft(emptyDraft)
      }
    })
  }

  // "Close this trade": a closing entry already attached to the opening one
  const closeTrade = (e: JournalEntry): void => {
    setTarget(e.symbol === undefined ? 'market' : 'ticker')
    setDraft({
      ...emptyDraft,
      kind: 'close',
      side: e.side ?? 'long',
      size: (leftToClose(e, closes.get(e.id) ?? []) ?? '').toString(),
      linkedId: e.id
    })
    setEditing(null)
    setFormOpen(true)
    if (e.symbol && e.providerId && (e.symbol !== symbol || e.providerId !== providerId))
      openSymbol(e.providerId, e.symbol)
  }

  const field = (
    label: string,
    value: string,
    set: (v: string) => void,
    placeholder?: string,
    wide = false
  ): React.JSX.Element => (
    <label className={'j-field' + (wide ? ' wide' : '')}>
      <span className="oc-label">{label}</span>
      <input
        className="st-input"
        value={value}
        placeholder={placeholder}
        onChange={(ev) => set(ev.target.value)}
      />
    </label>
  )

  const act = useRef<(action: EntryAction, e: JournalEntry) => void>(() => undefined)
  act.current = (action, e) => {
    if (action === 'edit') edit(e)
    else if (action === 'remove') remove(e)
    else if (action === 'close') closeTrade(e)
    else if (action === 'open') {
      if (e.providerId && e.symbol) openSymbol(e.providerId, e.symbol)
    } else {
      const open = e.kind === 'open' ? e : byId.get(e.linkedId ?? '')
      const ended = open && closes.get(open.id)
      if (open && ended) setPair({ open, closes: ended })
    }
  }
  const onAction = useCallback((a: EntryAction, e: JournalEntry) => act.current(a, e), [])
  const pairRef = useRef<HTMLDivElement>(null)
  const pairDrag = useDraggable(pairRef)
  useEscape(pair !== null, () => setPair(null))
  const pairPnl = pair && pnlOf(pair.open, pair.closes)

  return (
    <div className="notes-panel journal-panel">
      <div className="j-top">
        <button
          className={'pill on j-new' + (formOpen ? ' active' : '')}
          onClick={() => {
            // while an entry is edited: a new one instead
            setFormOpen(!formOpen || editing !== null)
            if (formOpen) setDraft(emptyDraft)
            setEditing(null)
          }}
        >
          {formOpen ? '▾' : '▸'} {t('jNew')}
        </button>
      </div>
      {formOpen && (
        <div className="j-form">
          <div className="j-row">
            <Segmented
              value={draft.kind}
              options={(['note', 'open', 'close'] as const).map((k) => ({
                value: k,
                label: t(KIND_LABEL[k])
              }))}
              onChange={(kind) => {
                setDraft({ ...draft, kind })
                if (kind !== 'note') setTarget('ticker') // a trade is always on a ticker
              }}
            />
            <span title={t('jTargetTip')}>
              <Segmented
                value={target}
                options={[
                  { value: 'ticker', label: symbolLabel(ticker.providerId, ticker.symbol) },
                  {
                    value: 'market',
                    label: t('jMarket'),
                    disabled: draft.kind !== 'note',
                    title: draft.kind !== 'note' ? t('jMarketTradeTip') : undefined
                  }
                ]}
                onChange={setTarget}
              />
            </span>
          </div>
          {draft.kind === 'close' && (
            <label className="j-field wide">
              <span className="oc-label">{t('jLinkTo')}</span>
              <select
                className="tf-select"
                value={draft.linkedId}
                onChange={(e) => setDraft({ ...draft, linkedId: e.target.value })}
              >
                <option value="">{t('jLinkNone')}</option>
                {openTrades.map((o) => (
                  <option key={o.id} value={o.id}>
                    {`${o.symbol ?? t('jMarket')} · ${formatEntryTime(o.at)} · ${summary(o)}`}
                  </option>
                ))}
              </select>
            </label>
          )}
          {draft.kind !== 'note' && (
            <div className="j-row">
              <Segmented
                value={draft.side}
                options={[
                  { value: 'long', label: t('jLong') },
                  { value: 'short', label: t('jShort') }
                ]}
                onChange={(side) => setDraft({ ...draft, side })}
              />
              {field(
                draft.kind === 'close' ? t('jExitPrice') : t('jEntryPrice'),
                draft.price,
                (v) => setDraft({ ...draft, price: v })
              )}
              {field(t('jSize'), draft.size, (v) => setDraft({ ...draft, size: v }))}
              {draft.kind === 'open' &&
                field(t('jStop'), draft.stop, (v) => setDraft({ ...draft, stop: v }))}
              {draft.kind === 'close' &&
                field(
                  t('jOutcome'),
                  draft.outcome,
                  (v) => setDraft({ ...draft, outcome: v }),
                  t('jOutcomeTip')
                )}
            </div>
          )}
          {draft.kind === 'open' && (
            <div className="j-row">
              {field(
                t('jTargets'),
                draft.targets,
                (v) => setDraft({ ...draft, targets: v }),
                t('jTargetsTip'),
                true
              )}
            </div>
          )}
          <textarea
            className="notes-edit"
            value={draft.text}
            placeholder={t(
              draft.kind === 'note'
                ? 'jTextNote'
                : draft.kind === 'open'
                  ? 'jTextOpen'
                  : 'jTextClose'
            )}
            onChange={(e) => setDraft({ ...draft, text: e.target.value.slice(0, MAX_LEN) })}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) save()
            }}
          />
          <label className="j-field wide">
            <span className="oc-label">{t('jFeeling')}</span>
            <textarea
              className="st-input j-feeling"
              rows={3}
              value={draft.feeling}
              placeholder={t('jFeelingTip')}
              onChange={(ev) => setDraft({ ...draft, feeling: ev.target.value.slice(0, MAX_LEN) })}
            />
          </label>
          {draft.kind !== 'note' && (
            <div className="j-field wide">
              <span className="oc-label">{t('jExecution')}</span>
              <span className="j-exec">
                {EXECUTION_FACES.map((face, i) => (
                  <button
                    key={face}
                    type="button"
                    className={'j-exec-btn' + (draft.execution === i + 1 ? ' on' : '')}
                    title={t(EXECUTION_TIPS[i])}
                    onClick={() =>
                      setDraft({ ...draft, execution: draft.execution === i + 1 ? 0 : i + 1 })
                    }
                  >
                    {face}
                  </button>
                ))}
              </span>
            </div>
          )}
          <JournalCheckin
            key={editing ?? 'new'}
            checkin={draft.checkin ?? blankCheckin(checkinRules.rules)}
            onChange={(checkin) => setDraft({ ...draft, checkin })}
            onClear={() => setDraft({ ...draft, checkin: null })}
            rules={checkinRules.rules}
            onRules={ownRules || !checkinRules.ready ? null : changeRules}
          />
          <TagPicker
            value={draft.tags}
            onChange={(v) => setDraft({ ...draft, tags: v })}
            known={knownTags}
          />
          {refused?.draft === draft && <div className="srv-warn">{refused.why}</div>}
          <div className="notes-actions">
            <button className="pill on" onClick={save}>
              {editing ? t('notesUpdate') : t('notesAdd')}
            </button>
            <button
              className="pill"
              onClick={() => {
                setDraft(emptyDraft)
                setEditing(null)
                setFormOpen(false)
              }}
            >
              {t('notesCancel')}
            </button>
            <span className="wl-hint small">{t('notesSaveTip')}</span>
          </div>
        </div>
      )}

      <input
        className="st-input j-search"
        placeholder={t('jSearch')}
        value={query}
        onChange={(e) => setQuery(e.target.value)}
      />
      <div className="j-filters">
        <span className="oc-label">{t('jShow')}</span>
        <button
          className={'pill' + (filters.ticker ? ' on' : '')}
          title={t('jFilterTickerTip')}
          onClick={() => setFilters({ ...filters, ticker: !filters.ticker })}
        >
          {t('jFilterTicker')} · {symbolLabel(providerId, symbol)}
        </button>
        <button
          className={'pill' + (filters.market ? ' on' : '')}
          title={t('jFilterMarketTip')}
          onClick={() => setFilters({ ...filters, market: !filters.market })}
        >
          {t('jFilterMarket')}
        </button>
        {day === null && !filters.ticker && !filters.market && (
          <span className="wl-hint small">{t('jAll')}</span>
        )}
        <span className="j-filter-date">
          {day !== null && (
            <button className="pill on" title={t('jcDayAll')} onClick={() => setDay(null)}>
              {dayTitle(day)} ✕
            </button>
          )}
          <button
            className="link-btn"
            title={t('jcCalendarTip')}
            aria-expanded={calendarOpen}
            onClick={() => setCalendarOpen(!calendarOpen)}
          >
            {calendarOpen ? '▾' : '▸'} {t('jcCalendar')}
          </button>
        </span>
      </div>
      {calendarOpen && <JournalCalendar days={days} today={today} day={day} onPick={pickDay} />}

      {list.length === 0 ? (
        <div className="wl-hint small">{t(day !== null ? 'jcDayEmpty' : 'jEmpty')}</div>
      ) : (
        <JournalList
          list={list}
          byId={byId}
          closes={closes}
          showTicker={!filters.ticker || filters.market}
          onAction={onAction}
        />
      )}

      {pair && (
        <div
          className="modal-backdrop"
          onMouseDown={(ev) => ev.target === ev.currentTarget && setPair(null)}
        >
          <div className="modal j-pair" ref={pairRef} style={pairDrag.style}>
            <div className="modal-head drag-handle" {...pairDrag.handleProps}>
              <b>{`${pair.open.symbol ?? t('jMarket')} · ${t('jSideBySide')}`}</b>
              <button className="icon-btn" onClick={() => setPair(null)} title={t('close')}>
                ×
              </button>
            </div>
            <div className="j-pair-cols">
              {[pair.open, ...pair.closes].map((e) => (
                <div key={e.id} className="j-pair-col">
                  <div className="oc-section">{t(KIND_LABEL[e.kind])}</div>
                  <div className="wl-hint small">{formatEntryTime(e.at)}</div>
                  <div className="j-summary">{summary(e)}</div>
                  <div className="note-text">{e.text}</div>
                  {e.targets && (
                    <div className="j-extra">
                      {t('jTargets')}: {e.targets}
                    </div>
                  )}
                  {e.feeling && (
                    <div className="j-extra">
                      {t('jFeeling')}: {e.feeling}
                    </div>
                  )}
                  {e.checkin && <CheckinView saved={e.checkin} />}
                </div>
              ))}
            </div>
            {pairPnl !== null && (
              <div className={'j-pnl ' + (pairPnl >= 0 ? 'up' : 'down')}>
                {t('jResult')}: {pnlText(pairPnl)}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  )
}

export default JournalPanel
