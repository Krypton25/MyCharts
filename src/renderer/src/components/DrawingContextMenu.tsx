import { useRef, useState } from 'react'
import { useDismiss } from '../lib/useDismiss'
import { useKeepInView } from '../lib/useKeepInView'
import { t } from '../i18n'
import type { Drawing } from '../../../shared/drawings'
import { KINDS } from '../lib/drawingKinds'
import type { DrawingsApi } from '../lib/useDrawings'
import ColorInput from './ColorInput'
import { copyDrawings, placeCopies } from '../lib/drawingClipboard'
import { keysFor } from '../lib/platform'
import { saveDrawingTemplate } from '../lib/askOverwrite'

interface Props {
  info: { id: string; x: number; y: number }
  drawings: DrawingsApi
  barSeconds: number // duration of a bar (a duplicate is moved a few bars to the right)
  width: number // width of the chart (the sub-menu opens on the left near the right edge)
  close: () => void
}

// Right-click on a drawing: the most used actions, close to the pointer
function DrawingContextMenu({
  info,
  drawings,
  barSeconds,
  width,
  close
}: Props): React.JSX.Element | null {
  const d: Drawing | undefined = drawings.list.find((x) => x.id === info.id)
  const ref = useRef<HTMLDivElement>(null)
  useKeepInView(ref)
  const [naming, setNaming] = useState<string | null>(null)

  useDismiss(ref, true, close)

  if (!d) return null
  const locked = d.locked === true
  const templates = drawings.templates[d.kind] ?? []
  const act = (fn: () => void) => (): void => {
    fn()
    close()
  }
  const flip = info.x > width - 400 // sub-menu on the left side

  const duplicate = (): void => {
    const first = d.points.reduce((a, p) => (p.time < a.time ? p : a))
    const to = { time: first.time + Math.max(1, barSeconds) * 3, price: first.price }
    drawings.addMany(placeCopies([d], to, { inFolder: true }), true)
  }
  const toFront = (): void => {
    const ids = drawings.list.map((x) => x.id).filter((id) => id !== d.id)
    drawings.reorder([...ids, d.id])
  }
  const toBack = (): void => {
    const ids = drawings.list.map((x) => x.id).filter((id) => id !== d.id)
    drawings.reorder([d.id, ...ids])
  }

  return (
    <div
      ref={ref}
      className={'dcm' + (flip ? ' flip' : '')}
      style={{ left: info.x + 4, top: info.y + 4 }}
      onContextMenu={(e) => e.preventDefault()}
    >
      <div className="dcm-title">{t(KINDS[d.kind].label)}</div>

      {!KINDS[d.kind].noTemplates && (
        <div className="dcm-item has-sub">
          <span>{t('dcmTemplates')}</span>
          <span className="dcm-arrow">▸</span>
          <div className="dcm-sub">
            {templates.length === 0 && <div className="dcm-empty">{t('dcmNoTpl')}</div>}
            {templates.map((tpl) => (
              <button
                key={tpl.id}
                className="dcm-item"
                disabled={locked}
                onClick={act(() => drawings.applyTemplate(d.id, tpl))}
              >
                <span className="dcm-dot" style={{ background: tpl.color }} />
                {tpl.name}
              </button>
            ))}
            <div className="dcm-sep" />
            {naming === null ? (
              <button className="dcm-item" onClick={() => setNaming('')}>
                {t('dcmSaveTpl')}
              </button>
            ) : (
              <div className="dcm-name">
                <input
                  className="wl-input"
                  autoFocus
                  value={naming}
                  placeholder={t('tplNamePlaceholder')}
                  onChange={(e) => {
                    setNaming(e.target.value)
                  }}
                  onKeyDown={(e) => {
                    if (e.key !== 'Enter') return
                    void saveDrawingTemplate(drawings, d, naming.trim() || t('tplTitle')).then(
                      (ok) => ok && close()
                    )
                  }}
                />
              </div>
            )}
          </div>
        </div>
      )}

      <div className="dcm-row">
        <span>{t('dcmOpacity')}</span>
        <input
          type="range"
          min={5}
          max={100}
          value={Math.round((d.opacity ?? 1) * 100)}
          disabled={locked}
          onChange={(e) => drawings.update(d.id, { opacity: Number(e.target.value) / 100 })}
        />
        <span className="dcm-val">{Math.round((d.opacity ?? 1) * 100)}%</span>
      </div>
      <div className="dcm-row">
        <span>{t('dcmColor')}</span>
        <ColorInput
          alpha
          value={d.color}
          disabled={locked}
          onChange={(c) => drawings.update(d.id, { color: c })}
        />
      </div>

      <div className="dcm-sep" />
      <button className="dcm-item" onClick={act(() => drawings.openSettings(d.id))}>
        {t('dcmSettings')}
      </button>
      <button className="dcm-item" onClick={act(duplicate)}>
        {t('dcmDuplicate')}
      </button>
      <button
        className="dcm-item"
        onClick={act(() =>
          copyDrawings(
            drawings.list.filter((x) => x.id === d.id || drawings.selectedIds.includes(x.id)),
            drawings.ticker
          )
        )}
      >
        <span>{t('dcmCopy')}</span>
        <span className="dcm-key">{keysFor('Ctrl+C')}</span>
      </button>
      <button className="dcm-item" onClick={act(() => drawings.update(d.id, { locked: !locked }))}>
        {locked ? t('dcmUnlock') : t('dcmLock')}
      </button>
      <button className="dcm-item" onClick={act(() => drawings.update(d.id, { hidden: true }))}>
        {t('dcmHide')}
      </button>
      <button className="dcm-item" onClick={act(toFront)}>
        {t('dcmFront')}
      </button>
      <button className="dcm-item" onClick={act(toBack)}>
        {t('dcmBack')}
      </button>
      <div className="dcm-sep" />
      <button
        className="dcm-item danger"
        disabled={locked}
        onClick={act(() => drawings.removeMany([d.id]))}
      >
        {t('dcmDelete')}
      </button>
    </div>
  )
}

export default DrawingContextMenu
