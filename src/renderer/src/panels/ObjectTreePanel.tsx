import { Fragment, useState } from 'react'
import { t } from '../i18n'
import { DEFAULT_SETTINGS, KINDS } from '../lib/drawingKinds'
import { useDrawingsApi } from '../lib/drawingsStore'
import { useDragReorder } from '../lib/useDragReorder'
import type { Drawing, DrawingFolder } from '../../../shared/drawings'
import { glyphClass } from '../lib/stampGlyphs'
import ColorInput from '../components/ColorInput'
import { EyeIcon, EyeOffIcon, GearIcon, LockIcon, UnlockIcon } from '../components/Icons'
import ConfirmButton from '../components/ConfirmButton'
import { indicatorParts } from '../lib/pineInputs'
import type { IndicatorsApi } from '../lib/useIndicatorManager'
import type { PanelProps } from './registry'

const WIDTHS = [1, 2, 3, 4, 5]
const EMPTY: Drawing[] = []
const NO_FOLDERS: DrawingFolder[] = []

// Short text after the name of a drawing (the text of a text box or an annotation)
function detailOf(d: Drawing): string {
  if (KINDS[d.kind].hasText) return (d.text ?? '').replace(/\s+/g, ' ').slice(0, 24)
  return ''
}

// Where a drawing of an indicator pane is: the indicator's short name, and whether it is on the active chart (the
// same uid, else the same script, as the chart shows it); null for the price pane
function paneOf(
  d: Drawing,
  indicators: IndicatorsApi | null
): { name: string; onChart: boolean } | null {
  const ref = d.pane
  if (!ref) return null
  const active =
    indicators?.active.find((a) => a.uid === ref.uid) ??
    indicators?.active.find((a) => a.scriptId === ref.scriptId)
  const def = indicators?.byId.get(active?.scriptId ?? ref.scriptId)
  const name = def ? indicatorParts(def.code, def.name, active?.inputs ?? {}).name : ref.scriptId
  return { name, onChart: active !== undefined }
}

const NO_FOLDER = 'no-folder' // the drop zone of the drawings out of any folder

// Side pane panel: the drawings of the chart, front first. Drag the grip to change the stacking order. Folders come
// first; a drawing dropped on a folder, or next to one of its drawings, goes into it.
function ObjectTreePanel({ indicators }: PanelProps): React.JSX.Element {
  const api = useDrawingsApi()
  const [naming, setNaming] = useState<{ id: string; name: string } | null>(null) // folder being renamed
  const rows = [...(api?.list ?? EMPTY)].reverse() // top of the list = in front
  const folders = api?.folders ?? NO_FOLDERS
  const known = new Set(folders.map((f) => f.id))
  const inFolder = (d: Drawing): string | null =>
    d.folder && known.has(d.folder) ? d.folder : null
  const folderOf = (id: string): string | null => {
    const d = rows.find((r) => r.id === id)
    return d ? inFolder(d) : null
  }
  const dnd = useDragReorder(
    rows,
    (d) => d.id,
    (ids, id, target) => api?.reorder([...ids].reverse(), { id, folder: folderOf(target) }) // the list is saved back to front
  )

  if (!api) return <div className="tree-empty">{t('treeEmpty')}</div>

  // A drag of a selected row takes the whole selection into the folder
  const dropInto =
    (folder: string | null) =>
    (id: string): void =>
      api.moveToFolder(api.selectedIds.includes(id) ? api.selectedIds : [id], folder)

  const newFolder = (): void => {
    const taken = new Set(folders.map((f) => f.name))
    let n = folders.length + 1
    while (taken.has(`${t('treeFolderName')} ${n}`)) n++
    const name = `${t('treeFolderName')} ${n}`
    const id = api.addFolder(name, api.selectedIds)
    if (id) setNaming({ id, name })
  }
  const endNaming = (save: boolean): void => {
    if (naming && save) api.updateFolder(naming.id, { name: naming.name })
    setNaming(null)
  }

  const folderRow = (f: DrawingFolder, count: number): React.JSX.Element => (
    <div
      className={'tree-row tree-folder' + (f.hidden ? ' off' : '') + dnd.zoneClass(f.id)}
      {...dnd.zoneProps(f.id, dropInto(f.id))}
      onClick={() => api.updateFolder(f.id, { collapsed: f.collapsed ? undefined : true })}
    >
      <button className="tree-btn" title={t('treeFolderFold')} aria-expanded={!f.collapsed}>
        {f.collapsed ? '▸' : '▾'}
      </button>
      {naming?.id === f.id ? (
        <input
          className="tree-folder-input"
          autoFocus
          maxLength={60}
          value={naming.name}
          onClick={(e) => e.stopPropagation()}
          onFocus={(e) => e.currentTarget.select()}
          onChange={(e) => setNaming({ id: f.id, name: e.target.value })}
          onBlur={() => endNaming(true)}
          onKeyDown={(e) => {
            e.stopPropagation() // Escape and Delete must not reach the drawing shortcuts
            if (e.key === 'Enter') endNaming(true)
            if (e.key === 'Escape') endNaming(false)
          }}
        />
      ) : (
        <span className="tree-name" title={f.name}>
          {f.name}
          <small>{count}</small>
        </span>
      )}
      <button
        className="tree-btn"
        title={t('treeFolderRename')}
        onClick={(e) => {
          e.stopPropagation()
          setNaming({ id: f.id, name: f.name })
        }}
      >
        ✎
      </button>
      <button
        className={'tree-btn' + (f.hidden ? ' on' : '')}
        title={t('treeFolderHide')}
        aria-pressed={f.hidden === true}
        onClick={(e) => {
          e.stopPropagation()
          api.updateFolder(f.id, { hidden: f.hidden ? undefined : true })
        }}
      >
        {f.hidden ? <EyeOffIcon /> : <EyeIcon />}
      </button>
      <button
        className="tree-btn"
        title={t('treeFolderDelete')}
        onClick={(e) => {
          e.stopPropagation()
          api.removeFolder(f.id)
        }}
      >
        ✕
      </button>
    </div>
  )

  const drawingRow = (d: Drawing, folder: DrawingFolder | null): React.JSX.Element => {
    const folderHidden = folder?.hidden === true
    const def = KINDS[d.kind]
    const keys = def.settings ?? DEFAULT_SETTINGS
    const selected = api.selectedIds.includes(d.id)
    const detail = detailOf(d)
    const pane = paneOf(d, indicators)
    return (
      <div
        key={d.id}
        className={
          'tree-row' +
          (selected ? ' selected' : '') +
          (d.hidden || folderHidden ? ' off' : '') +
          (folder ? ' in-folder' : '') +
          dnd.dropClass(d.id)
        }
        {...dnd.rowProps(d.id)}
        onClick={(e) => {
          if (e.shiftKey || e.ctrlKey || e.metaKey) api.toggleSelect(d.id)
          else api.select([d.id])
        }}
        onDoubleClick={(e) => {
          if ((e.target as HTMLElement).closest('input, select, button')) return
          api.select([d.id])
          api.focus(d.id) // center the chart on it
        }}
      >
        <span className="tree-grip" title={t('treeDrag')} {...dnd.handleProps(d.id)}>
          ⋮⋮
        </span>
        <span className="tree-icon" style={{ color: d.color }}>
          {d.kind === 'symbol' ? (
            <span className={glyphClass(d.text ?? '')}>{d.text}</span>
          ) : (
            def.icon
          )}
        </span>
        <span
          className="tree-name"
          title={
            pane
              ? `${t(def.label)} · ${t(pane.onChart ? 'treePaneTip' : 'treePaneGoneTip').replace('{name}', pane.name)}`
              : t(def.label)
          }
        >
          {t(def.label)}
          {detail && <small>{detail}</small>}
          {pane && (
            <small className={'tree-pane' + (pane.onChart ? '' : ' gone')}>
              {pane.onChart ? pane.name : t('treePaneGone').replace('{name}', pane.name)}
            </small>
          )}
        </span>
        {keys.includes('color') && (
          <ColorInput
            alpha
            value={d.color}
            align="right"
            disabled={d.locked}
            onChange={(v) => api.update(d.id, { color: v })}
          />
        )}
        {keys.includes('width') && (
          <select
            value={d.lineWidth}
            disabled={d.locked}
            title={t('setWidth')}
            onClick={(e) => e.stopPropagation()}
            onChange={(e) => api.update(d.id, { lineWidth: Number(e.target.value) })}
          >
            {WIDTHS.map((w) => (
              <option key={w} value={w}>
                {w}
              </option>
            ))}
          </select>
        )}
        <button
          className={'tree-btn' + (d.hidden ? ' on' : '')}
          title={t('treeHide')}
          onClick={(e) => {
            e.stopPropagation()
            api.update(d.id, { hidden: d.hidden ? undefined : true })
          }}
        >
          {d.hidden ? <EyeOffIcon /> : <EyeIcon />}
        </button>
        <button
          className={'tree-btn' + (d.locked ? ' on' : '')}
          title={t('treeLock')}
          onClick={(e) => {
            e.stopPropagation()
            api.update(d.id, { locked: d.locked ? undefined : true })
          }}
        >
          {d.locked ? <LockIcon /> : <UnlockIcon />}
        </button>
        <button
          className="tree-btn"
          title={t('toolSettings')}
          onClick={(e) => {
            e.stopPropagation()
            api.select([d.id])
            api.openSettings(d.id)
          }}
        >
          <GearIcon />
        </button>
        <button
          className="tree-btn"
          title={t('treeDelete')}
          disabled={d.locked}
          onClick={(e) => {
            e.stopPropagation()
            api.removeMany([d.id])
          }}
        >
          ✕
        </button>
      </div>
    )
  }

  const loose = rows.filter((d) => inFolder(d) === null)

  return (
    <div className="tree">
      <div className="tree-head">
        <span>{rows.length}</span>
        <button className="tree-clear" title={t('treeFolderNewTip')} onClick={newFolder}>
          {t('treeFolderNew')}
        </button>
        {folders.length > 0 && (
          <select
            className="tree-move"
            title={t('treeFolderMoveTip')}
            value=""
            disabled={api.selectedIds.length === 0}
            onChange={(e) =>
              api.moveToFolder(
                api.selectedIds,
                e.target.value === NO_FOLDER ? null : e.target.value
              )
            }
          >
            <option value="" disabled>
              {t('treeFolderMove')}
            </option>
            <option value={NO_FOLDER}>{t('treeFolderNone')}</option>
            {folders.map((f) => (
              <option key={f.id} value={f.id}>
                {f.name}
              </option>
            ))}
          </select>
        )}
        <ConfirmButton
          className="tree-clear"
          label={t('treeClear')}
          armedLabel={t('toolConfirm')}
          armedTitle={t('treeClear')}
          disabled={rows.every((d) => d.locked)}
          onConfirm={() => api.removeMany(rows.map((d) => d.id))}
        />
      </div>
      {rows.length === 0 && <div className="tree-empty">{t('treeEmpty')}</div>}
      {folders.map((f) => {
        const own = rows.filter((d) => inFolder(d) === f.id)
        return (
          <Fragment key={f.id}>
            {folderRow(f, own.length)}
            {!f.collapsed && own.map((d) => drawingRow(d, f))}
          </Fragment>
        )
      })}
      {folders.length > 0 && (
        <div
          className={'tree-loose' + dnd.zoneClass(NO_FOLDER)}
          {...dnd.zoneProps(NO_FOLDER, dropInto(null))}
        >
          {t('treeFolderNone')}
        </div>
      )}
      {loose.map((d) => drawingRow(d, null))}
    </div>
  )
}

export default ObjectTreePanel
