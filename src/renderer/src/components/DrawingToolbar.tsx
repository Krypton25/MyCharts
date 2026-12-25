import { useEffect, useRef, useState } from 'react'
import { requestAgentPanel } from '../lib/agentBridge'
import Flyout from './Flyout'
import { toolHint } from '../lib/shortcutHints'
import { t, type TextKey } from '../i18n'
import type { DrawingKind } from '../../../shared/drawings'
import { KINDS, TOOL_MENUS, menuOfKind, type ToolMenuId } from '../lib/drawingKinds'
import StampPicker from './StampPicker'
import { glyphClass } from '../lib/stampGlyphs'
import type { DrawingsApi } from '../lib/useDrawings'
import type { IndicatorsApi } from '../lib/useIndicatorManager'
import DrawingSettings from './DrawingSettings'
import ColorInput from './ColorInput'
import ConfirmButton from './ConfirmButton'
import ScrollStrip from './ScrollStrip'
import FavoritesBar, { FAV_BAR_SHOWN_PREF } from './FavoritesBar'
import { onAction } from '../lib/actions'
import { cleanFavorites, favoriteAt, FAVORITES_PREF, GLYPH_FAV } from '../lib/drawFavorites'
import { usePref } from '../lib/usePref'
import { CURSOR_STYLES, useCursorStyle, type CursorStyle } from '../lib/chartCursor'
import {
  MAGNET_CANDLES_PREF,
  MAGNET_INDICATORS_PREF,
  MAGNET_MODE_PREF,
  MAGNET_PREF,
  magnetModeOf,
  magnetNow,
  type MagnetMode
} from '../lib/useDrawingTools'
import { AgentIcon, EyeIcon, TrashIcon } from './Icons'
import { useEscape } from '../lib/useDismiss'

interface DrawingToolbarProps {
  drawings: DrawingsApi
  indicators: IndicatorsApi
  intraday?: boolean // timeframe of the chart: dates are edited with their hours
  lastPrice?: number // last price of the chart: prices are edited with the decimals of its axis
  disabled?: boolean // chart types that are not based on time: no drawings
}

// Horseshoe magnet as a solid silhouette (follows the text colour): the arch, then the two pole tips set apart
const CURSOR_ICON: Record<CursorStyle, string> = { cross: '✛', dot: '•', arrow: '↖', demo: '✎' }
const SELECT_ICON = '⛶' // multi-select: in the cursor menu, and on the cursor button while it is on
const CURSOR_LABEL: Record<CursorStyle, TextKey> = {
  cross: 'cursorCross',
  dot: 'cursorDot',
  arrow: 'cursorArrow',
  demo: 'cursorDemo'
}

// A menu label "Elliott impulse wave (1-2-3-4-5)": the name on the first line, the hint in brackets under it, smaller
// (the narrow menu columns used to break the line anywhere)
function ToolLabel({ text }: { text: string }): React.JSX.Element {
  const at = text.indexOf(' (')
  if (at < 0 || !text.endsWith(')')) return <span className="draw-flyout-label">{text}</span>
  return (
    <span className="draw-flyout-label">
      {text.slice(0, at)}
      <small>{text.slice(at + 2, -1)}</small>
    </span>
  )
}

function MagnetIcon(): React.JSX.Element {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
      <path d="M3 11a9 9 0 0 1 18 0v4.5h-6V11a3 3 0 0 0-6 0v4.5H3z" />
      <path d="M3 17h6v4H3zM15 17h6v4h-6z" />
    </svg>
  )
}

const MAGNET_MODES: { id: MagnetMode; label: TextKey; tip: TextKey }[] = [
  { id: 'normal', label: 'magnetNormal', tip: 'magnetNormalTip' },
  { id: 'strong', label: 'magnetStrong', tip: 'magnetStrongTip' }
]

type HideMode = 'drawings' | 'indicators' | 'all'
type RemoveMode = 'drawings' | 'indicators' | 'both'

const HIDE_LABEL = {
  drawings: 'toolHideDrawings',
  indicators: 'toolHideIndicators',
  all: 'toolHideAll'
} as const satisfies Record<HideMode, TextKey>

const REMOVE_LABEL = {
  drawings: 'toolRemoveDrawings',
  indicators: 'toolRemoveIndicators',
  both: 'toolRemoveBoth'
} as const satisfies Record<RemoveMode, TextKey>

// Left toolbar of the chart: cursor (its menu holds multi-select), eraser, color, drawing menus, magnet, favorites bar,
// hide all, delete. Undo / redo: Ctrl+Z / Ctrl+Y only
function DrawingToolbar({
  drawings,
  indicators,
  intraday = false,
  lastPrice = 0,
  disabled
}: DrawingToolbarProps): React.JSX.Element {
  const { tool, setTool, selectedIds } = drawings
  const [openCat, setOpenCat] = useState<
    ToolMenuId | 'hide' | 'remove' | 'magnet' | 'cursor' | null
  >(null)
  const [cursorStyle, setCursorStyle] = useCursorStyle()
  const [lastHide, setLastHide] = useState<HideMode>('drawings') // what the eye button does when clicked
  const [magnet, setMagnet] = usePref<boolean>(MAGNET_PREF, true)
  const [snapCandles, setSnapCandles] = usePref<boolean>(MAGNET_CANDLES_PREF, true)
  const [snapIndicators, setSnapIndicators] = usePref<boolean>(MAGNET_INDICATORS_PREF, false)
  const [savedMode, setMagnetMode] = usePref<MagnetMode>(MAGNET_MODE_PREF, 'normal')
  const magnetMode = magnetModeOf(savedMode)
  const [ctrl, setCtrl] = useState(false) // Ctrl held: the magnet works the other way round meanwhile
  useEffect(() => {
    const key = (e: KeyboardEvent): void => setCtrl(e.ctrlKey || e.metaKey)
    const off = (): void => setCtrl(false)
    window.addEventListener('keydown', key)
    window.addEventListener('keyup', key)
    window.addEventListener('blur', off)
    return () => {
      window.removeEventListener('keydown', key)
      window.removeEventListener('keyup', key)
      window.removeEventListener('blur', off)
    }
  }, [])
  const magnetActive = magnetNow(magnet, magnetMode, ctrl) !== null
  const [lastKind, setLastKind] = useState<Partial<Record<ToolMenuId, DrawingKind>>>({})
  // drawing kinds, and stamps as "glyph:<emoji or icon>"
  const [savedFavorites, setFavorites] = usePref<string[]>(FAVORITES_PREF, [])
  const favorites = cleanFavorites(savedFavorites)
  const [favShown, setFavShown] = usePref<boolean>(FAV_BAR_SHOWN_PREF, true)
  const toggleFavorite = (item: string): void =>
    setFavorites(
      favorites.includes(item) ? favorites.filter((k) => k !== item) : [...favorites, item]
    )

  // A press anywhere else, or Escape, closes the open menu (not useDismiss: each button has its own .draw-cat box)
  useEscape(openCat !== null, () => setOpenCat(null))
  useEffect(() => {
    if (!openCat) return
    const onDown = (e: PointerEvent): void => {
      if (!(e.target as HTMLElement).closest('.draw-cat')) setOpenCat(null)
    }
    window.addEventListener('pointerdown', onDown, true)
    return () => window.removeEventListener('pointerdown', onDown, true)
  }, [openCat])

  // What is hidden right now
  const hideNow: HideMode | null =
    drawings.hidden && indicators.hiddenAll
      ? 'all'
      : drawings.hidden
        ? 'drawings'
        : indicators.hiddenAll
          ? 'indicators'
          : null

  const applyHide = (mode: HideMode | null): void => {
    drawings.setHidden(mode === 'drawings' || mode === 'all')
    indicators.setHiddenAll(mode === 'indicators' || mode === 'all')
  }

  const chooseHide = (mode: HideMode): void => {
    setLastHide(mode)
    applyHide(hideNow === mode ? null : mode)
    setOpenCat(null)
  }

  const removable = drawings.list.filter((d) => drawings.hideLocked || !d.locked).length
  const canRemove: Record<RemoveMode, boolean> = {
    drawings: removable > 0,
    indicators: indicators.active.length > 0,
    both: removable > 0 || indicators.active.length > 0
  }

  // Removing everything asks for a second click (ConfirmButton)
  const remove = (mode: RemoveMode): void => {
    if (mode === 'drawings' || mode === 'both')
      drawings.removeMany(
        drawings.list.map((d) => d.id),
        drawings.hideLocked
      )
    if (mode === 'indicators' || mode === 'both') indicators.removeAll()
    setOpenCat(null)
  }

  const lockedToggle = (
    <label className="draw-flyout-check">
      <input
        type="checkbox"
        checked={drawings.hideLocked}
        onChange={(e) => drawings.setHideLocked(e.target.checked)}
      />
      {t('toolIncludeLocked')}
    </label>
  )

  const toggle = (id: 'cursor' | 'select' | 'eraser' | 'quickMeasure' | DrawingKind): void =>
    setTool(tool === id ? 'cursor' : id) // click the active tool again: back to the cursor

  // Cursor (or multi-select while it is on) and eraser: plain buttons
  const simple = (
    id: 'cursor' | 'select' | 'eraser',
    icon: React.ReactNode,
    label: TextKey
  ): React.JSX.Element => (
    <button
      key={id}
      className={'sidebar-btn' + (tool === id ? ' active' : '')}
      title={toolHint(t(label), id)}
      aria-label={t(label)}
      onClick={() => toggle(id)}
    >
      {icon}
    </button>
  )

  const pick = (kind: DrawingKind): void => {
    toggle(kind)
    setLastKind((prev) => ({ ...prev, [menuOfKind(kind)]: kind }))
    setOpenCat(null)
  }

  const pickGlyph = (glyph: string): void => {
    drawings.setGlyph(glyph)
    setTool('symbol')
    setOpenCat(null)
  }

  // Alt+1 … Alt+0: the tool at that place of the favorites bar, shown or not. Like the key of a tool, it picks and
  // never goes back to the cursor (a key held down repeats).
  const pickFavorite = (digit: number): void => {
    const item = disabled ? undefined : favoriteAt(favorites, digit)
    if (!item) return
    if (item.startsWith(GLYPH_FAV)) pickGlyph(item.slice(GLYPH_FAV.length))
    else setTool(item as DrawingKind)
  }
  const pickFavoriteRef = useRef(pickFavorite)
  useEffect(() => {
    pickFavoriteRef.current = pickFavorite
  })
  useEffect(
    () =>
      onAction((id) => {
        if (id.startsWith('fav:')) pickFavoriteRef.current(Number(id.slice(4)))
      }),
    []
  )

  return (
    <>
      <div className={'draw-toolbar' + (disabled ? ' chart-off' : '')} data-settings="size">
        <ScrollStrip
          axis="y"
          bleed="right"
          backTitle={t('scrollUp')}
          forwardTitle={t('scrollDown')}
        >
          <div className="draw-cat">
            {tool === 'select'
              ? simple('select', SELECT_ICON, 'toolSelect')
              : simple('cursor', CURSOR_ICON[cursorStyle], 'toolCursor')}
            <button
              className="draw-split-arrow"
              title={t('cursorMenu')}
              aria-label={t('cursorMenu')}
              onClick={() => setOpenCat(openCat === 'cursor' ? null : 'cursor')}
            >
              ▸
            </button>
            {openCat === 'cursor' && (
              <Flyout className="draw-flyout">
                <button
                  className={'draw-flyout-item' + (tool === 'select' ? ' active' : '')}
                  title={toolHint(t('toolSelect'), 'select')}
                  onClick={() => {
                    toggle('select')
                    setOpenCat(null)
                  }}
                >
                  <span className="draw-flyout-icon">{SELECT_ICON}</span>
                  <ToolLabel text={t('toolSelect')} />
                </button>
                <div className="draw-flyout-title">{t('cursorMenu')}</div>
                {CURSOR_STYLES.map((s) => (
                  <button
                    key={s}
                    className={
                      'draw-flyout-item' + (cursorStyle === s && tool !== 'select' ? ' active' : '')
                    }
                    onClick={() => {
                      setCursorStyle(s)
                      if (tool === 'select') setTool('cursor')
                      setOpenCat(null)
                    }}
                  >
                    <span className="draw-flyout-icon">{CURSOR_ICON[s]}</span>
                    {t(CURSOR_LABEL[s])}
                  </button>
                ))}
              </Flyout>
            )}
          </div>
          {simple('eraser', '⌫', 'toolEraser')}
          <ColorInput
            alpha
            className="draw-color"
            value={drawings.color}
            title={t('toolColor')}
            align="side"
            onChange={drawings.setColor}
          />
          <div className="draw-sep" />
          {TOOL_MENUS.map((menu) => {
            const kinds = menu.sections.flatMap((s) => s.kinds)
            const active =
              kinds.includes(tool as DrawingKind) ||
              (menu.id === 'stamps' && tool === 'symbol') ||
              (menu.id === 'measure' && tool === 'quickMeasure')
            const last = lastKind[menu.id]
            const icon =
              menu.id === 'stamps' && tool === 'symbol' ? (
                <span className={glyphClass(drawings.glyph)}>{drawings.glyph}</span>
              ) : active && tool !== 'quickMeasure' ? (
                KINDS[tool as DrawingKind].icon
              ) : last ? (
                KINDS[last].icon
              ) : (
                menu.icon
              )
            // long menus put their sections side by side
            const wide = kinds.length > 10 && menu.sections.length > 1
            return (
              <div className="draw-cat" key={menu.id}>
                <button
                  className={'sidebar-btn' + (active ? ' active' : '')}
                  title={t(menu.label)}
                  aria-label={t(menu.label)}
                  onClick={() => setOpenCat(openCat === menu.id ? null : menu.id)}
                >
                  {icon}
                  <span className="draw-cat-arrow">▸</span>
                </button>
                {openCat === menu.id && (
                  <Flyout className={'draw-flyout' + (wide ? ' draw-flyout-wide' : '')}>
                    <div className="draw-flyout-head">{t(menu.label)}</div>
                    <div className="draw-flyout-sections">
                      {menu.sections.map((sec) => (
                        <div className="draw-flyout-section" key={sec.label}>
                          <div className="draw-flyout-title">{t(sec.label)}</div>
                          {sec.kinds.map((id) => (
                            <div className="draw-flyout-row" key={id}>
                              <button
                                className={'draw-flyout-item' + (tool === id ? ' active' : '')}
                                title={toolHint(t(KINDS[id].label), id)}
                                onClick={() => pick(id)}
                              >
                                <span className="draw-flyout-icon">{KINDS[id].icon}</span>
                                <ToolLabel text={t(KINDS[id].label)} />
                              </button>
                              <button
                                type="button"
                                className={'draw-fav-star' + (favorites.includes(id) ? ' on' : '')}
                                title={favorites.includes(id) ? t('favRemove') : t('favAdd')}
                                aria-label={favorites.includes(id) ? t('favRemove') : t('favAdd')}
                                aria-pressed={favorites.includes(id)}
                                onClick={() => toggleFavorite(id)}
                              >
                                {favorites.includes(id) ? '★' : '☆'}
                              </button>
                            </div>
                          ))}
                          {menu.id === 'measure' && (
                            <div className="draw-flyout-row">
                              <button
                                className={
                                  'draw-flyout-item' + (tool === 'quickMeasure' ? ' active' : '')
                                }
                                title={t('quickMeasureTip')}
                                onClick={() => {
                                  toggle('quickMeasure')
                                  setOpenCat(null)
                                }}
                              >
                                <span className="draw-flyout-icon">⇲</span>
                                {t('quickMeasure')}
                              </button>
                            </div>
                          )}
                        </div>
                      ))}
                    </div>
                    {menu.id === 'stamps' && (
                      <StampPicker
                        glyph={drawings.glyph}
                        active={tool === 'symbol'}
                        onPick={pickGlyph}
                        isFavorite={(g) => favorites.includes(`${GLYPH_FAV}${g}`)}
                        onToggleFavorite={(g) => toggleFavorite(`${GLYPH_FAV}${g}`)}
                      />
                    )}
                  </Flyout>
                )}
              </div>
            )
          })}
          <div className="draw-sep" />
          <div className="draw-cat">
            <button
              className={'sidebar-btn' + (magnetActive ? ' active' : '')}
              title={t('toolMagnet')}
              aria-label={t('toolMagnet')}
              aria-pressed={magnetActive}
              onClick={() => setMagnet(!magnet)}
            >
              <MagnetIcon />
            </button>
            <button
              className="draw-split-arrow"
              title={t('magnetMenu')}
              aria-label={t('magnetMenu')}
              onClick={() => setOpenCat(openCat === 'magnet' ? null : 'magnet')}
            >
              ▸
            </button>
            {openCat === 'magnet' && (
              <Flyout className="draw-flyout">
                <div className="draw-flyout-title">{t('magnetModeTitle')}</div>
                {MAGNET_MODES.map((m) => (
                  <button
                    key={m.id}
                    className={
                      'draw-flyout-item' + (magnet && magnetMode === m.id ? ' active' : '')
                    }
                    title={t(m.tip)}
                    onClick={() => {
                      setMagnetMode(m.id)
                      setMagnet(true) // picking a magnet turns it on
                    }}
                  >
                    {t(m.label)}
                  </button>
                ))}
                <div className="draw-flyout-title">{t('magnetMenu')}</div>
                <label className="draw-flyout-check" title={t('magnetCandlesTip')}>
                  <input
                    type="checkbox"
                    checked={snapCandles}
                    onChange={(e) => setSnapCandles(e.target.checked)}
                  />
                  {t('magnetCandles')}
                </label>
                <label className="draw-flyout-check" title={t('magnetIndicatorsTip')}>
                  <input
                    type="checkbox"
                    checked={snapIndicators}
                    onChange={(e) => setSnapIndicators(e.target.checked)}
                  />
                  {t('magnetIndicators')}
                </label>
              </Flyout>
            )}
          </div>
          <button
            className={'sidebar-btn' + (favShown && favorites.length > 0 ? ' active' : '')}
            title={
              favorites.length > 0 ? t(favShown ? 'favBarHide' : 'favBarShow') : t('favBarEmpty')
            }
            aria-label={t('favBarTitle')}
            aria-pressed={favShown}
            disabled={favorites.length === 0}
            onClick={() => setFavShown(!favShown)}
          >
            ★
          </button>
          <div className="draw-cat">
            <button
              className={'sidebar-btn' + (hideNow ? ' active' : '')}
              title={hideNow ? t('toolShowAll') : t(HIDE_LABEL[lastHide])}
              aria-label={hideNow ? t('toolShowAll') : t(HIDE_LABEL[lastHide])}
              onClick={() => applyHide(hideNow ? null : lastHide)}
            >
              <EyeIcon />
            </button>
            <button
              className="draw-split-arrow"
              title={t('toolHideMenu')}
              aria-label={t('toolHideMenu')}
              onClick={() => setOpenCat(openCat === 'hide' ? null : 'hide')}
            >
              ▸
            </button>
            {openCat === 'hide' && (
              <Flyout className="draw-flyout">
                {lockedToggle}
                {(['drawings', 'indicators', 'all'] as const).map((m) => (
                  <button
                    key={m}
                    className={'draw-flyout-item' + (hideNow === m ? ' active' : '')}
                    onClick={() => chooseHide(m)}
                  >
                    {t(HIDE_LABEL[m])}
                  </button>
                ))}
              </Flyout>
            )}
          </div>
          <div className="draw-cat">
            {selectedIds.length > 0 ? (
              <button
                className="sidebar-btn"
                title={t('toolDelete')}
                aria-label={t('toolDelete')}
                onClick={() => drawings.removeMany(selectedIds)}
              >
                <TrashIcon />
              </button>
            ) : (
              <ConfirmButton
                className="sidebar-btn"
                label={<TrashIcon />}
                title={t('toolRemoveDrawings')}
                armedLabel={<TrashIcon />}
                armedTitle={t('toolConfirm')}
                disabled={!canRemove.drawings}
                onConfirm={() => remove('drawings')}
              />
            )}
            <button
              className="draw-split-arrow"
              title={t('toolRemoveMenu')}
              aria-label={t('toolRemoveMenu')}
              onClick={() => setOpenCat(openCat === 'remove' ? null : 'remove')}
            >
              ▸
            </button>
            {openCat === 'remove' && (
              <Flyout className="draw-flyout">
                {lockedToggle}
                {(['drawings', 'indicators', 'both'] as const).map((m) => (
                  <ConfirmButton
                    key={m}
                    className="draw-flyout-item"
                    label={t(REMOVE_LABEL[m])}
                    armedLabel={t('toolConfirm')}
                    armedTitle={t(REMOVE_LABEL[m])}
                    disabled={!canRemove[m]}
                    onConfirm={() => remove(m)}
                  />
                ))}
              </Flyout>
            )}
          </div>
        </ScrollStrip>
        {/* AI agent: opens its panel (chat, connections of outside AI apps); desktop only */}
        {!window.api.remote && (
          <button
            className="sidebar-btn agents-btn"
            title={t('agentsTip')}
            aria-label={t('panelAgent')}
            onClick={requestAgentPanel}
          >
            <AgentIcon />
          </button>
        )}
      </div>
      {tool !== 'cursor' &&
        tool !== 'select' &&
        tool !== 'eraser' &&
        tool !== 'quickMeasure' &&
        (drawings.templates[tool]?.length ?? 0) > 0 && (
          <div className="draw-tpl-bar">
            <span>{t('tplForNew')}</span>
            <select
              value={drawings.activeTemplate(tool)?.id ?? ''}
              onChange={(e) => drawings.setActiveTemplate(tool, e.target.value || null)}
            >
              <option value="">{t('tplNone')}</option>
              {(drawings.templates[tool] ?? []).map((tpl) => (
                <option key={tpl.id} value={tpl.id}>
                  {tpl.name}
                </option>
              ))}
            </select>
          </div>
        )}
      {!disabled && favShown && (
        <FavoritesBar
          tool={tool}
          glyph={drawings.glyph}
          onPick={(k) => setTool(tool === k ? 'cursor' : k)}
          onPickGlyph={(g) =>
            tool === 'symbol' && drawings.glyph === g ? setTool('cursor') : pickGlyph(g)
          }
        />
      )}
      <DrawingSettings drawings={drawings} intraday={intraday} lastPrice={lastPrice} />
    </>
  )
}

// Same bar, shown greyed out and unusable: for a cell that holds no price chart (the liquidation heatmap)
export function DisabledToolbar(): React.JSX.Element {
  return (
    <div className="draw-toolbar chart-off" aria-hidden="true">
      <button className="sidebar-btn" tabIndex={-1}>
        ↖
      </button>
      <button className="sidebar-btn" tabIndex={-1}>
        ⛶
      </button>
      <button className="sidebar-btn" tabIndex={-1}>
        ⌫
      </button>
      <div className="draw-sep" />
      {TOOL_MENUS.map((menu) => (
        <button key={menu.id} className="sidebar-btn" tabIndex={-1}>
          {menu.icon}
        </button>
      ))}
      <div className="draw-sep" />
      <button className="sidebar-btn" tabIndex={-1}>
        <MagnetIcon />
      </button>
      <button className="sidebar-btn" tabIndex={-1}>
        <EyeIcon />
      </button>
      <button className="sidebar-btn" tabIndex={-1}>
        <TrashIcon />
      </button>
    </div>
  )
}

export default DrawingToolbar
