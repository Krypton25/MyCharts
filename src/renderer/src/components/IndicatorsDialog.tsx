import { byName } from '../../../shared/searchRank'
import { useEffect, useRef, useState, useSyncExternalStore } from 'react'
import { t } from '../i18n'
import { confirmResetScript } from '../lib/resetScript'
import type { ScriptDef } from '../../../shared/indicators'
import { BUILTIN_CATEGORIES, SCRIPT_DOCS, VOLUME_ID } from '../lib/indicatorLibrary'
import { parsePineInputs } from '../lib/pineInputs'
import { useDragReorder } from '../lib/useDragReorder'
import { useDraggable } from '../lib/useDraggable'
import type { IndicatorsApi } from '../lib/useIndicatorManager'
import type { VolumeApi } from '../lib/useVolumeSettings'
import IndicatorInputs from './IndicatorInputs'
import { NEW_SCRIPT_KINDS } from '../lib/scriptTemplates'
import ScriptEditor, { type EditorInit } from './ScriptEditor'
import NativeCode from './NativeCode'
import ScriptDoc from './ScriptDoc'
import { isEditableNative } from '../lib/nativeSources'
import { copyInit, editInit, newInit } from '../lib/scriptEdit'
import { useUnsaved } from '../lib/unsaved'
import { BookIcon, CodeIcon, EyeIcon, EyeOffIcon, GearIcon } from './Icons'

type Tab = 'favorites' | 'builtin' | 'custom'

const VOLUME_CAT = 'Volume'
const VOLUME_DEF: ScriptDef = {
  id: VOLUME_ID,
  name: 'Volume',
  description: '',
  doc: SCRIPT_DOCS[VOLUME_ID],
  code: '',
  builtin: true
}

// What the dialog showed when it was closed (tab, scroll of the list): the next opening starts there
const lastView: { tab: Tab | null; scroll: Partial<Record<Tab, number>> } = {
  tab: null,
  scroll: {}
}

// A script is found by its name, short title, description, category or the initials of its name
// ("vrvp" finds Visible Range Volume Profile)
const shortTitle = (code: string): string =>
  /shorttitle\s*[=:]\s*["']([^"']*)["']/.exec(code)?.[1] ?? ''
const initials = (name: string): string =>
  name
    .replace(/\([^)]*\)/g, ' ')
    .split(/[^A-Za-z0-9]+/)
    .filter((w) => w !== '')
    .map((w) => w[0])
    .join('')
    .toLowerCase()
const matches = (q: string, ...texts: string[]): boolean =>
  q === '' || texts.some((x) => x.toLowerCase().includes(q))
const scriptMatches = (s: ScriptDef, q: string): boolean =>
  matches(q, s.name, shortTitle(s.code), s.description, s.category ?? '') ||
  (q.replace(/[^a-z0-9]/g, '').length > 1 &&
    initials(s.name).startsWith(q.replace(/[^a-z0-9]/g, '')))

// Small screen (phone, narrow window): one column, "On the chart" becomes a tab and the sections a drop-down list
const NARROW_QUERY = '(max-width: 760px)'
const narrowList = (): MediaQueryList | null =>
  typeof window.matchMedia === 'function' ? window.matchMedia(NARROW_QUERY) : null
const subscribeNarrow = (onChange: () => void): (() => void) => {
  const mq = narrowList()
  mq?.addEventListener('change', onChange)
  return () => mq?.removeEventListener('change', onChange)
}
const isNarrow = (): boolean => narrowList()?.matches ?? false

interface Props {
  indicators: IndicatorsApi
  volume: VolumeApi
  onClose: () => void
}

// Indicator manager: library (favorites, included, personal scripts) and the indicators on the chart
function IndicatorsDialog({ indicators, volume, onClose }: Props): React.JSX.Element {
  const { active, scripts, byId, favorites, status } = indicators
  const [tab, setTab] = useState<Tab>(
    lastView.tab ?? (favorites.length > 0 ? 'favorites' : 'builtin')
  )
  const [query, setQuery] = useState('')
  const narrow = useSyncExternalStore(subscribeNarrow, isNarrow, () => false)
  const [chartTab, setChartTab] = useState(false) // narrow layout: the "On the chart" tab is open
  const showChart = !narrow || chartTab
  const showLib = !narrow || !chartTab
  const [editor, setEditor] = useState<{ key: number; init: EditorInit } | null>(null)
  const { onDirty, leave } = useUnsaved() // of the script being edited
  // the read-only code of a drawing computed by the app
  const [viewing, setViewing] = useState<ScriptDef | null>(null)
  const [readingId, setReading] = useState<string | null>(null) // the script whose description is open
  const reading = readingId === VOLUME_ID ? VOLUME_DEF : readingId ? byId.get(readingId) : undefined
  const [openInputs, setOpenInputs] = useState<string | null>(null)
  const rootRef = useRef<HTMLDivElement>(null)
  const drag = useDraggable(rootRef, 'indicators')
  const dnd = useDragReorder(
    active,
    (a) => a.uid,
    (ids) => indicators.reorder(ids)
  )

  useEffect(() => {
    rootRef.current?.focus() // keys go to the dialog, not to the chart behind it
  }, [])

  const q = query.trim().toLowerCase()
  const found = scripts.filter((s) => {
    // a replaced script is only listed where the user would look for their own: a favorite, or an edited one (Reset)
    const listed = !s.superseded || s.original !== undefined
    const inTab =
      tab === 'favorites'
        ? favorites.includes(s.id)
        : tab === 'builtin'
          ? s.builtin && listed
          : !s.builtin
    return inTab && scriptMatches(s, q)
  })
  const list = byName(found, q, (s) => s.name)
  const volumeFound = matches(q, 'volume', t('indVolumeDesc'))
  const volumeShown =
    volumeFound && (tab === 'builtin' || (tab === 'favorites' && favorites.includes(VOLUME_ID)))

  const openEditor = (init: EditorInit): void => setEditor({ key: Date.now(), init })

  // Every script is edited in place (an included one keeps its original: Reset); ⎘ makes a personal copy
  const startEdit = (s: ScriptDef): void => void editInit(s).then(openEditor)
  const startEditDoc = (s: ScriptDef): void =>
    void editInit(s).then((init) => {
      setReading(null)
      openEditor({ ...init, showDoc: true })
    })
  const startCopy = (s: ScriptDef): void => void copyInit(s).then(openEditor)

  const listRef = useRef<HTMLDivElement>(null)

  // The list opens where it was left in this tab
  useEffect(() => {
    lastView.tab = tab
    const el = listRef.current
    if (el) el.scrollTop = lastView.scroll[tab] ?? 0
  }, [tab, editor, readingId])

  // Included scripts are listed by category, Volume first (the volume of the price pane heads it)
  const categories = [VOLUME_CAT, ...BUILTIN_CATEGORIES.filter((c) => c !== VOLUME_CAT)]
  // while searching, the category of the closest name comes first
  const ordered =
    q === '' ? categories : [...new Set([...list.flatMap((s) => s.category ?? []), ...categories])]
  const groups: { title: string | null; items: ScriptDef[] }[] =
    tab === 'builtin'
      ? ordered
          .map((c) => ({
            title: c,
            items: list.filter((s) => s.category === c)
          }))
          .filter((g) => g.items.length > 0 || (g.title === VOLUME_CAT && volumeShown))
      : [{ title: null, items: list }]

  const renderVolume = (): React.JSX.Element => {
    const fav = favorites.includes(VOLUME_ID)
    return (
      <div className="ind-item" key={VOLUME_ID}>
        <button
          className={'ind-star' + (fav ? ' on' : '')}
          title={t('indFavorite')}
          onClick={() => indicators.toggleFavorite(VOLUME_ID)}
        >
          {fav ? '★' : '☆'}
        </button>
        <div className="ind-item-text">
          <div className="ind-item-name">Volume</div>
          <div className="ind-item-desc">{t('indVolumeDesc')}</div>
        </div>
        <button className="tree-btn" title={t('indDocRead')} onClick={() => setReading(VOLUME_ID)}>
          <BookIcon />
        </button>
        {volume.settings.removed ? (
          <button
            className="ind-btn primary"
            onClick={() => volume.update({ removed: false, visible: true })}
          >
            + {t('indAdd')}
          </button>
        ) : (
          <button className="ind-btn" onClick={() => volume.update({ removed: true })}>
            {t('indRemoveShort')}
          </button>
        )}
      </div>
    )
  }

  const renderItem = (s: ScriptDef): React.JSX.Element => {
    const fav = favorites.includes(s.id)
    const readOnly = s.native !== undefined && !isEditableNative(s.native)
    return (
      <div className="ind-item" key={s.id}>
        <button
          className={'ind-star' + (fav ? ' on' : '')}
          title={t('indFavorite')}
          onClick={() => indicators.toggleFavorite(s.id)}
        >
          {fav ? '★' : '☆'}
        </button>
        <div className="ind-item-text">
          <div className="ind-item-name">
            {s.name}
            {s.original !== undefined && (
              <button
                className="ind-modified"
                title={t(s.editedNative ? 'indModifiedNativeTip' : 'indModifiedTip')}
                onClick={() =>
                  void confirmResetScript().then((ok) => ok && indicators.resetScript(s.id))
                }
              >
                ✎ ↺
              </button>
            )}
          </div>
          {s.description && (
            <div className="ind-item-desc" title={s.description}>
              {s.description}
            </div>
          )}
        </div>
        <button className="tree-btn" title={t('indDocRead')} onClick={() => setReading(s.id)}>
          <BookIcon />
        </button>
        {readOnly && (
          <button className="tree-btn" title={t('indViewCode')} onClick={() => setViewing(s)}>
            <CodeIcon />
          </button>
        )}
        {!readOnly && (
          <button className="tree-btn" title={t('indEditCode')} onClick={() => startEdit(s)}>
            <CodeIcon />
          </button>
        )}
        {s.builtin && !readOnly && (
          <button className="tree-btn" title={t('indCopy')} onClick={() => startCopy(s)}>
            ⎘
          </button>
        )}
        <button className="ind-btn primary" onClick={() => indicators.addIndicator(s.id)}>
          + {t('indAdd')}
        </button>
      </div>
    )
  }

  return (
    <div
      className="ind-backdrop"
      onMouseDown={(e) => e.target === e.currentTarget && leave(onClose)}
    >
      <div
        className={
          'ind-modal' + (editor || viewing || reading ? ' editing' : '') + (narrow ? ' narrow' : '')
        }
        ref={rootRef}
        style={drag.style}
        tabIndex={-1}
        onKeyDown={(e) => {
          if (
            e.key === 'Escape' &&
            !editor &&
            !viewing &&
            !reading &&
            !(e.target instanceof HTMLTextAreaElement)
          )
            onClose() // while editing: "Back to the list" instead
          e.stopPropagation() // Delete / Backspace must not reach the drawing shortcuts behind
        }}
      >
        <div className="ind-head drag-handle" {...drag.handleProps}>
          <span>{t('indicators')}</span>
          <button className="tree-btn" title={t('indClose')} onClick={() => leave(onClose)}>
            ✕
          </button>
        </div>
        <div className="ind-body">
          {/* table of contents: jump to a section of the included scripts */}
          {!editor && !viewing && !reading && tab === 'builtin' && !narrow && (
            <div className="ind-col ind-toc">
              <div className="ind-col-title">{t('indToc')}</div>
              {groups
                .map((g) => g.title ?? '')
                .map((title) => (
                  <button
                    key={title}
                    className="ind-toc-item"
                    onClick={() =>
                      listRef.current
                        ?.querySelector(`[data-cat="${CSS.escape(title)}"]`)
                        ?.scrollIntoView({ block: 'start', behavior: 'smooth' })
                    }
                  >
                    {title}
                  </button>
                ))}
            </div>
          )}
          <div
            className={
              'ind-col ind-lib' + (showLib || editor || viewing || reading ? '' : ' tabs-only')
            }
          >
            {reading ? (
              <div className="ind-editor">
                <div className="ind-editor-top">
                  <input className="ind-name" value={reading.name} readOnly />
                </div>
                <div className="sdoc-page">
                  <ScriptDoc script={reading} onEdit={() => startEditDoc(reading)} />
                </div>
                <div className="ind-editor-actions">
                  <button className="ind-btn" onClick={() => setReading(null)}>
                    {t('indBack')}
                  </button>
                  {reading.id !== VOLUME_ID && (
                    <button
                      className="ind-btn primary"
                      onClick={() => indicators.addIndicator(reading.id)}
                    >
                      + {t('indAdd')}
                    </button>
                  )}
                </div>
              </div>
            ) : viewing?.native ? (
              <NativeCode
                name={viewing.name}
                native={viewing.native}
                backLabel={t('indBack')}
                onBack={() => setViewing(null)}
              />
            ) : editor ? (
              <ScriptEditor
                key={editor.key}
                indicators={indicators}
                init={editor.init}
                backLabel={t('indBack')}
                onDirty={onDirty}
                onBack={() =>
                  leave(() => {
                    setEditor(null)
                    if (!editor.init.id?.startsWith('builtin:')) setTab('custom')
                  })
                }
              />
            ) : (
              <>
                <div className="ind-tabs">
                  {(
                    [
                      ['favorites', 'indTabFavorites'],
                      ['builtin', 'indTabIncluded'],
                      ['custom', 'indTabMine']
                    ] as const
                  ).map(([id, label]) => (
                    <button
                      key={id}
                      className={'ind-tab' + (tab === id && !chartTab ? ' active' : '')}
                      onClick={() => {
                        setTab(id)
                        setChartTab(false)
                      }}
                    >
                      {id === 'favorites' ? '★ ' : ''}
                      {t(label)}
                    </button>
                  ))}
                  {narrow && (
                    <button
                      className={'ind-tab' + (chartTab ? ' active' : '')}
                      onClick={() => setChartTab(true)}
                    >
                      {t('indOnChart')} ({active.length})
                    </button>
                  )}
                </div>
                {showLib && narrow && tab === 'builtin' && (
                  <select
                    className="st-input ind-toc-select"
                    value=""
                    aria-label={t('indToc')}
                    onChange={(e) =>
                      listRef.current
                        ?.querySelector(`[data-cat="${CSS.escape(e.target.value)}"]`)
                        ?.scrollIntoView({ block: 'start', behavior: 'smooth' })
                    }
                  >
                    <option value="" disabled>
                      {t('indToc')}…
                    </option>
                    {groups.map((g) => (
                      <option key={g.title ?? ''} value={g.title ?? ''}>
                        {g.title}
                      </option>
                    ))}
                  </select>
                )}
                {showLib && (
                  <>
                    <input
                      className="ind-search"
                      placeholder={t('indSearch')}
                      value={query}
                      onChange={(e) => setQuery(e.target.value)}
                    />
                    {tab === 'custom' &&
                      NEW_SCRIPT_KINDS.map((k, i) => (
                        <button
                          key={k.id}
                          className={i === 0 ? 'ind-btn primary ind-new' : 'ind-btn ind-new'}
                          title={t(k.tip)}
                          onClick={() => openEditor(newInit(k.code))}
                        >
                          + {t(k.label)}
                        </button>
                      ))}
                    <div
                      className="ind-list"
                      ref={listRef}
                      onScroll={(e) => {
                        lastView.scroll[tab] = e.currentTarget.scrollTop
                      }}
                    >
                      {tab === 'favorites' && volumeShown && renderVolume()}
                      {list.length === 0 && !volumeShown && tab !== 'builtin' && (
                        <div className="tree-empty">{t('indEmptyList')}</div>
                      )}
                      {groups.map((g) => (
                        <div key={g.title ?? 'all'} data-cat={g.title ?? ''}>
                          {g.title && <div className="ind-cat">{g.title}</div>}
                          {g.title === VOLUME_CAT && volumeShown && renderVolume()}
                          {g.items.map(renderItem)}
                        </div>
                      ))}
                    </div>
                  </>
                )}
              </>
            )}
          </div>

          {!editor && !viewing && !reading && showChart && (
            <div className="ind-col ind-chart">
              {!narrow && <div className="ind-col-title">{t('indOnChart')}</div>}
              <div className="ind-list">
                {active.length === 0 && <div className="tree-empty">{t('indEmptyChart')}</div>}
                {active.map((a) => {
                  const def = byId.get(a.scriptId)
                  const st = status[a.uid]
                  const inputs = def ? parsePineInputs(def.code) : []
                  return (
                    <div
                      key={a.uid}
                      className={'ind-active' + (a.visible ? '' : ' off') + dnd.dropClass(a.uid)}
                      {...dnd.rowProps(a.uid)}
                    >
                      <div className="ind-active-head">
                        <span
                          className="tree-grip"
                          title={t('treeDrag')}
                          {...dnd.handleProps(a.uid)}
                        >
                          ⋮⋮
                        </span>
                        <span className="ind-active-name">
                          {def?.name ?? a.scriptId}
                          {st?.busy ? ' …' : ''}
                        </span>
                        <button
                          className={'tree-btn' + (a.visible ? '' : ' on')}
                          title={t('indHide')}
                          onClick={() => indicators.setVisible(a.uid, !a.visible)}
                        >
                          {a.visible ? <EyeIcon /> : <EyeOffIcon />}
                        </button>
                        {def && (
                          <button
                            className="tree-btn"
                            title={t('indDocRead')}
                            onClick={() => setReading(def.id)}
                          >
                            <BookIcon />
                          </button>
                        )}
                        {inputs.length > 0 && (
                          <button
                            className={'tree-btn' + (openInputs === a.uid ? ' on' : '')}
                            title={t('indInputs')}
                            onClick={() => setOpenInputs(openInputs === a.uid ? null : a.uid)}
                          >
                            <GearIcon />
                          </button>
                        )}
                        <button
                          className="tree-btn"
                          title={t('indRemove')}
                          onClick={() => indicators.removeIndicator(a.uid)}
                        >
                          ✕
                        </button>
                      </div>
                      {st?.error && <div className="ind-error">{st.error}</div>}
                      {st && st.warnings.length > 0 && (
                        <div className="ind-warn">{st.warnings.join(' · ')}</div>
                      )}
                      {openInputs === a.uid && inputs.length > 0 && (
                        <IndicatorInputs indicators={indicators} uid={a.uid} />
                      )}
                    </div>
                  )
                })}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}

export default IndicatorsDialog
