import {
  moveDailyCheckins,
  needsMove,
  sanitizeCheckin,
  type Checkin
} from '../../../shared/checkin'
import type { SavedPlan } from '../../../shared/planCheck'
import { asArray, asRecord } from '../../../shared/values'
import { setPrefShared } from './prefsBus'
import { newId } from '../../../shared/newId'

export type EntryKind = 'note' | 'open' | 'close'

export interface JournalEntry {
  id: string
  at: number // ms, when it was written
  edited?: number
  kind: EntryKind
  providerId?: string // absent = an entry about the market, not about a ticker
  symbol?: string
  text: string // what happened, what was expected, what was learnt
  side?: 'long' | 'short'
  price?: number // entry price (open) or exit price (close)
  size?: number // position size, in units of the symbol
  stop?: number
  targets?: string // free text: several targets, levels, conditions
  feeling?: string // state of mind, confidence, mistakes to avoid
  tags?: string
  linkedId?: string // closing entry: the opening entry it answers
  outcome?: number // result of the trade as entered by hand (currency), when it is not computed
  plan?: SavedPlan // a plan rated by the Plan check of Paper trading
  checkin?: Checkin // rules ticked and ratings given when it was written (optional)
  execution?: number // how well the trade was carried out, 1 (crying) to 5 (very happy)
}

// The entries as saved, completed: a file edited by hand must not take the panel down
export function sanitizeEntries(raw: unknown): JournalEntry[] {
  const text = (v: unknown): string | undefined =>
    typeof v === 'string' && v !== '' ? v : undefined
  const number = (v: unknown): number | undefined =>
    typeof v === 'number' && Number.isFinite(v) ? v : undefined
  return asArray(asRecord(raw).entries).flatMap((v): JournalEntry[] => {
    const e = asRecord(v)
    const id = text(e.id)
    if (!id) return []
    const execution = number(e.execution)
    return [
      {
        ...(e as Partial<JournalEntry>),
        id,
        at: number(e.at) ?? 0,
        kind: e.kind === 'open' || e.kind === 'close' ? e.kind : 'note',
        text: text(e.text) ?? '',
        symbol: text(e.symbol),
        tags: text(e.tags),
        targets: text(e.targets),
        feeling: text(e.feeling),
        side: e.side === 'long' || e.side === 'short' ? e.side : undefined,
        price: number(e.price),
        size: number(e.size),
        stop: number(e.stop),
        outcome: number(e.outcome),
        execution:
          execution !== undefined && [1, 2, 3, 4, 5].includes(execution) ? execution : undefined,
        checkin: sanitizeCheckin(e.checkin) ?? undefined
      }
    ]
  })
}

const ORIGIN = {}

export interface OldNote {
  id: string
  at: number
  edited?: number
  text: string
}

// The notes written before the journal existed (pref 'notes', by "source:symbol") as free-text entries, newest first
export const entriesOfNotes = (notes: Record<string, OldNote[]>): JournalEntry[] =>
  Object.entries(notes)
    .flatMap(([k, list]) => {
      const sep = k.indexOf(':')
      return (Array.isArray(list) ? list : []).map<JournalEntry>((n) => ({
        id: n.id ?? newId(),
        at: n.at ?? Date.now(),
        edited: n.edited,
        kind: 'note',
        providerId: sep > 0 ? k.slice(0, sep) : undefined,
        symbol: sep > 0 ? k.slice(sep + 1) : undefined,
        text: String(n.text ?? '')
      }))
    })
    .sort((a, b) => b.at - a.at)

// The journal as saved, with what the older versions kept elsewhere: their notes (brought over while the journal is
// empty) and their daily check-ins. null when it could not be read: writing then would lose entries.
async function readJournal(): Promise<{
  saved: object | undefined
  entries: JournalEntry[]
  checkins: object | null // the check-ins preference, when its days have just been moved into `entries`
  changed: boolean
} | null> {
  const res = await window.api.prefs.get().catch(() => null)
  if (!res?.ok) return null
  const saved = res.prefs.journal as { entries?: unknown } | undefined
  if (saved !== undefined && !Array.isArray(saved?.entries)) return null
  const kept = (saved?.entries ?? []) as JournalEntry[]
  const old =
    kept.length === 0 ? entriesOfNotes((res.prefs.notes ?? {}) as Record<string, OldNote[]>) : []
  const move = needsMove(res.prefs.journalCheckins)
  const all = [...kept, ...old]
  return {
    saved,
    entries: move ? moveDailyCheckins(all, res.prefs.journalCheckins) : all,
    checkins: move ? (res.prefs.journalCheckins as object) : null,
    changed: move || old.length > 0
  }
}

function writeJournal(
  journal: NonNullable<Awaited<ReturnType<typeof readJournal>>>,
  entries: JournalEntry[]
): void {
  setPrefShared('journal', { ...journal.saved, entries }, ORIGIN)
  if (journal.checkins)
    setPrefShared('journalCheckins', { ...journal.checkins, moved: true }, ORIGIN)
}

// Brings over what the older versions kept elsewhere, once. An open Journal panel follows the change.
export async function upgradeJournal(): Promise<void> {
  const journal = await readJournal()
  if (journal?.changed) writeJournal(journal, journal.entries)
}

// Adds an entry from outside the Journal panel. The saved journal is read just before: writing from a copy, or from
// nothing when it could not be read, would lose entries.
export async function addJournalEntry(entry: Omit<JournalEntry, 'id' | 'at'>): Promise<boolean> {
  const journal = await readJournal()
  if (!journal) return false
  writeJournal(journal, [{ ...entry, id: newId(), at: Date.now() }, ...journal.entries])
  return true
}
