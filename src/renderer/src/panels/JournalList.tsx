import { memo } from 'react'
import { t } from '../i18n'
import { formatEntryTime } from '../lib/format'
import { rowKeys } from '../lib/rowKeys'
import { isClosed, leftToClose } from '../../../shared/tradeResult'
import { CheckinView } from './JournalCheckin'
import { PlanEntry } from './JournalPlan'
import {
  EXECUTION_FACES,
  EXECUTION_TIPS,
  KIND_LABEL,
  pnlOf,
  pnlText,
  splitTags,
  summary
} from '../lib/journalText'
import type { JournalEntry } from '../lib/journalStore'

export type EntryAction = 'edit' | 'remove' | 'close' | 'pair' | 'open'

// The entries of the Journal. Apart from the form, which is rendered at each letter typed in it.
function JournalList({
  list,
  byId,
  closes,
  showTicker,
  onAction
}: {
  list: JournalEntry[]
  byId: ReadonlyMap<string, JournalEntry>
  closes: ReadonlyMap<string, JournalEntry[]> // the closes of each trade, by the id of its opening entry
  showTicker: boolean
  onAction: (action: EntryAction, entry: JournalEntry) => void
}): React.JSX.Element {
  return (
    <>
      {list.map((e) => {
        const open = e.kind === 'open' ? e : byId.get((e.kind === 'close' && e.linkedId) || '')
        // on the opening entry, what all its closes made together
        const ended = e.kind === 'open' ? (closes.get(e.id) ?? []) : e.kind === 'close' ? [e] : []
        const paired = open !== undefined && ended.length > 0
        const pnl = paired ? pnlOf(open, ended) : null
        const left = e.kind === 'open' && paired ? leftToClose(e, ended) : null
        const button = (action: EntryAction, title: string, text: string): React.JSX.Element => (
          <button className="icon-btn" title={title} onClick={() => onAction(action, e)}>
            {text}
          </button>
        )
        return (
          <div
            key={e.id}
            className={'note-item j-item ' + e.kind}
            {...rowKeys(() => onAction('edit', e))}
          >
            <div className="note-meta">
              <span>
                <b className={'j-badge ' + (e.plan ? 'plan' : e.kind)}>
                  {e.plan && e.kind === 'note' ? t('pcPlan') : t(KIND_LABEL[e.kind])}
                </b>{' '}
                {formatEntryTime(e.at)}
                {e.edited ? ` · ${t('notesEdited').replace('{d}', formatEntryTime(e.edited))}` : ''}
              </span>
              {e.symbol && showTicker && (
                <button className="link-btn" onClick={() => onAction('open', e)}>
                  {e.symbol}
                </button>
              )}
              {!e.symbol && <span className="wl-hint small">{t('jMarket')}</span>}
              <span className="note-btns">
                {e.kind === 'open' && !isClosed(e, ended) && button('close', t('jCloseTrade'), '⇥')}
                {paired && button('pair', t('jSideBySide'), '⇄')}
                {button('edit', t('notesEdit'), '✎')}
                {button('remove', t('notesDelete'), '✕')}
              </span>
            </div>
            {e.kind !== 'note' && <div className="j-summary">{summary(e)}</div>}
            {e.plan && <PlanEntry plan={e.plan} />}
            {e.text && <div className="note-text">{e.text}</div>}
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
            {e.execution !== undefined && (
              <div className="j-extra" title={t(EXECUTION_TIPS[e.execution - 1])}>
                {t('jExecution')}: {EXECUTION_FACES[e.execution - 1]}
              </div>
            )}
            {e.tags && (
              <div className="j-extra">
                {splitTags(e.tags)
                  .map((x) => `#${x}`)
                  .join(' ')}
              </div>
            )}
            {pnl !== null && (
              <div className={'j-pnl ' + (pnl >= 0 ? 'up' : 'down')}>
                {t('jResult')}: {pnlText(pnl)}
              </div>
            )}
            {left !== null && left > 0 && (
              <div className="j-extra">
                {t('jLeftOpen').replace('{n}', String(left)).replace('{m}', String(e.size))}
              </div>
            )}
          </div>
        )
      })}
    </>
  )
}

export default memo(JournalList)
