import { t } from '../i18n'
import { num } from './format'
import { closedResult } from '../../../shared/tradeResult'
import type { EntryKind, JournalEntry } from './journalStore'

// How the entries of the Journal are written, in its form and in its list

export const KIND_LABEL: Record<EntryKind, 'jKindNote' | 'jKindOpen' | 'jKindClose'> = {
  note: 'jKindNote',
  open: 'jKindOpen',
  close: 'jKindClose'
}
// Execution: five faces, from crying to very happy
export const EXECUTION_FACES = ['😢', '🙁', '😐', '🙂', '😄'] as const
export const EXECUTION_TIPS = ['jExec1', 'jExec2', 'jExec3', 'jExec4', 'jExec5'] as const

export const splitTags = (s: string | undefined): string[] =>
  (s ?? '')
    .split(',')
    .map((x) => x.trim())
    .filter((x) => x !== '')

export const summary = (e: JournalEntry): string =>
  [
    e.side && t(e.side === 'long' ? 'jLong' : 'jShort'),
    e.price !== undefined && `@ ${e.price}`,
    e.size !== undefined && `× ${e.size}`,
    e.stop !== undefined && `${t('jStop')} ${e.stop}`
  ]
    .filter(Boolean)
    .join(' · ')

// Result of a close, or of the closes of a trade together
export const pnlOf = (open: JournalEntry, closes: JournalEntry[]): number | null =>
  closedResult(open, closes).money
export const pnlText = (v: number): string => `${v > 0 ? '+' : ''}${num(v)}`
