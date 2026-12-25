import { useState } from 'react'
import { t, type TextKey } from '../i18n'
import { VISIBILITY_UNITS, type PlotStyle, type VisibilityUnit } from '../../../shared/indicators'
import type { IndicatorLegendItem } from '../lib/useIndicators'
import type { IndicatorsApi } from '../lib/useIndicatorManager'
import IndicatorInputs from './IndicatorInputs'
import ColorInput from './ColorInput'
import ScriptDoc from './ScriptDoc'
import { requestScriptEdit } from '../lib/scriptEditRequest'
import { plotSwatches, styleElements, type StyleSwatch } from '../lib/scriptStyle'

type Tab = 'inputs' | 'style' | 'visibility' | 'doc'

const TABS: { id: Tab; label: TextKey }[] = [
  { id: 'inputs', label: 'indTabInputs' },
  { id: 'style', label: 'indTabStyle' },
  { id: 'visibility', label: 'indTabVisibility' },
  { id: 'doc', label: 'indDoc' }
]

const UNIT_LABEL: Record<VisibilityUnit, TextKey> = {
  m: 'visMinutes',
  h: 'visHours',
  d: 'visDays',
  w: 'visWeeks',
  M: 'visMonths'
}

const WIDTHS = [1, 2, 3, 4, 5]
const LINE_STYLES = [
  { id: 'solid', label: 'setSolid' },
  { id: 'dashed', label: 'setDashed' },
  { id: 'dotted', label: 'setDotted' }
] as const

// Settings window of an indicator (legend cogwheel): parameters, look of each plot, timeframes where it is drawn
function IndicatorSettings({
  indicators,
  item
}: {
  indicators: IndicatorsApi
  item: IndicatorLegendItem
}): React.JSX.Element {
  const [tab, setTab] = useState<Tab>('inputs')
  const a = indicators.active.find((x) => x.uid === item.uid)
  if (!a) return <></>
  const style = a.style ?? {}
  const def = indicators.byId.get(a.scriptId)

  const setPlot = (title: string, patch: PlotStyle): void => {
    const next: PlotStyle = { ...style[title], ...patch }
    // A value equal to the default is not kept
    if (next.visible === true) delete next.visible
    if (next.color === undefined) delete next.color
    if (next.colors && Object.keys(next.colors).length === 0) delete next.colors
    const rest = { ...style }
    if (Object.keys(next).length === 0) delete rest[title]
    else rest[title] = next
    indicators.patch(a.uid, { style: rest })
  }

  const plots = new Map(item.result?.plots.map((p) => [p.title, p]))
  const elements = tab === 'style' && item.result ? styleElements(item.result, a.style) : []

  // One colour per swatch; a plot edited this way drops the single colour set over all its points
  const swatches = (key: string, list: StyleSwatch[]): React.JSX.Element => (
    <span className="ind-swatches">
      {list.map((s) => (
        <ColorInput
          key={s.key}
          alpha
          title={t('indStyleSwatchTip')}
          value={style[key]?.color ?? s.value}
          onChange={(v) => {
            const rest = { ...style[key]?.colors }
            if (v === s.key) delete rest[s.key]
            else rest[s.key] = v
            setPlot(key, { colors: rest, color: undefined })
          }}
        />
      ))}
    </span>
  )

  const hiddenOn = a.hiddenOn ?? []
  const toggleUnit = (u: VisibilityUnit, shown: boolean): void =>
    indicators.patch(a.uid, {
      hiddenOn: shown ? hiddenOn.filter((x) => x !== u) : [...hiddenOn, u]
    })

  return (
    <div className="ind-settings">
      <div className="ds-seg ind-tabs">
        {TABS.map((x) => (
          <button key={x.id} className={tab === x.id ? 'active' : ''} onClick={() => setTab(x.id)}>
            {t(x.label)}
          </button>
        ))}
      </div>

      {tab === 'inputs' && !item.native && (
        <div className="ind-bar-close">
          <label className="ind-input">
            <input
              type="checkbox"
              checked={a.barClose ?? item.wholeLive}
              onChange={(e) => indicators.patch(a.uid, { barClose: e.target.checked })}
            />
            <span>{t('indBarClose')}</span>
            {item.wholeLive && <span className="ind-badge">{t('indBarCloseRecommended')}</span>}
          </label>
          <div className="ind-hint">
            {t(item.wholeLive ? 'indBarCloseWhole' : 'indBarCloseStream')}
            {a.barClose !== undefined && (
              <button
                className="ind-btn"
                onClick={() => indicators.patch(a.uid, { barClose: null })}
              >
                {t('indBarCloseAuto')}
              </button>
            )}
          </div>
        </div>
      )}
      {tab === 'inputs' &&
        (item.hasInputs ? (
          <IndicatorInputs indicators={indicators} uid={a.uid} />
        ) : (
          <div className="ind-empty">{t('indNoInputs')}</div>
        ))}

      {tab === 'style' && (
        <>
          {item.styleRows.length === 0 && elements.length === 0 && (
            <div className="ind-empty">{t('indNoPlots')}</div>
          )}
          {item.styleRows.map((p) => {
            const st = style[p.title] ?? {}
            const plot = plots.get(p.title)
            const several = plot ? plotSwatches(plot, style[p.title]) : null
            const hasLine = p.kind === 'line' || p.kind === 'level' || p.kind === 'area'
            return (
              <div className="ind-style-row" key={p.title}>
                <input
                  type="checkbox"
                  checked={st.visible !== false}
                  onChange={(e) => setPlot(p.title, { visible: e.target.checked })}
                />
                <span className="ind-style-name" title={p.title}>
                  {p.title}
                </span>
                {several ? (
                  swatches(p.title, several)
                ) : (
                  <ColorInput
                    alpha
                    value={st.color ?? p.color}
                    onChange={(v) => setPlot(p.title, { color: v })}
                  />
                )}
                {hasLine && (
                  <select
                    value={st.lineWidth ?? p.lineWidth}
                    onChange={(e) => setPlot(p.title, { lineWidth: parseInt(e.target.value, 10) })}
                  >
                    {WIDTHS.map((w) => (
                      <option key={w} value={w}>
                        {w}px
                      </option>
                    ))}
                  </select>
                )}
                {hasLine && (
                  <select
                    value={st.lineStyle ?? (p.kind === 'level' ? 'dashed' : 'solid')}
                    onChange={(e) =>
                      setPlot(p.title, { lineStyle: e.target.value as PlotStyle['lineStyle'] })
                    }
                  >
                    {LINE_STYLES.map((s) => (
                      <option key={s.id} value={s.id}>
                        {t(s.label)}
                      </option>
                    ))}
                  </select>
                )}
              </div>
            )
          })}
          {elements.length > 0 && (
            <div className="ds-title" title={t('indStyleFillsTip')}>
              {t('indStyleDrawings')}
            </div>
          )}
          {elements.map((e) => (
            <div className="ind-style-row" key={e.key}>
              <input
                type="checkbox"
                checked={style[e.key]?.visible !== false}
                onChange={(ev) => setPlot(e.key, { visible: ev.target.checked })}
              />
              <span className="ind-style-name" title={e.name ?? t(e.label)}>
                {e.name ? `${e.name} · ${t(e.label)}` : t(e.label)}
              </span>
              {swatches(e.key, e.swatches)}
            </div>
          ))}
          {(item.styleRows.length > 0 || elements.length > 0) && (
            <button className="ind-btn" onClick={() => indicators.patch(a.uid, { style: {} })}>
              {t('indReset')}
            </button>
          )}
        </>
      )}

      {tab === 'doc' && def && (
        <div className="sdoc-tab">
          <ScriptDoc script={def} onEdit={() => requestScriptEdit(def.id, true)} />
        </div>
      )}

      {tab === 'visibility' && (
        <>
          <div className="ds-title">{t('indVisibleOn')}</div>
          {VISIBILITY_UNITS.map((u) => (
            <label className="ind-input" key={u}>
              <span>{t(UNIT_LABEL[u])}</span>
              <input
                type="checkbox"
                checked={!hiddenOn.includes(u)}
                onChange={(e) => toggleUnit(u, e.target.checked)}
              />
            </label>
          ))}
        </>
      )}
    </div>
  )
}

export default IndicatorSettings
