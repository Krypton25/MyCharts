import { useEffect, useMemo, useRef, useState } from 'react'
import { t } from '../i18n'
import { isOnline } from '../lib/online'
import { usePref } from '../lib/usePref'
import { formatNewsTime, formatPercent, formatPrice } from '../lib/format'
import { colorOf, squarify } from '../lib/treemap'
import type { HeatmapQuote } from '../../../shared/heatmap'
import type { KeptState } from '../lib/useKept'

const HEADER_PX = 13 // group name strip

export interface TreemapItem {
  key: string
  label: string // written on the tile
  value: number // tile size
  pct: number | null // colour
  tip: string
  onOpen?: () => void
  onMenu?: (e: React.MouseEvent) => void
}
export interface TreemapGroup {
  name: string
  items: TreemapItem[]
}

// One open / closed state for the maps of all the tabs; a folded map asks for nothing
export const useMapOpen = (): [boolean, (open: boolean) => void] => {
  const [open, setOpen] = usePref<boolean>('moHeatmapOpen', true)
  return [open, setOpen]
}

// Lines of the tooltip of a quoted tile
export const quoteTip = (name: string, q: HeatmapQuote): string =>
  `${name} (${q.symbol})\n${q.price !== null ? `${formatPrice(q.price)} ${q.currency ?? ''} · ` : ''}${formatPercent(q.changePct)}`

interface Props {
  title: string
  groups: TreemapGroup[]
  state: Pick<KeptState<unknown>, 'data' | 'error' | 'old'>
  full?: number // % at which the colour is full
  controls?: React.ReactNode // right of the title (period buttons)
  legend?: string // what size and colour mean
}

// Heatmap of the Market overview: groups of tiles, size = value, colour = move
function TreemapView({
  title,
  groups,
  state,
  full = 3,
  controls,
  legend
}: Props): React.JSX.Element {
  const [open, setOpen] = useMapOpen()
  const [width, setWidth] = useState(0)
  const hostRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const el = hostRef.current
    if (!el) return
    const ro = new ResizeObserver(() => setWidth(el.clientWidth))
    ro.observe(el)
    setWidth(el.clientWidth)
    return () => ro.disconnect()
  }, [open])

  const height = Math.round(Math.max(200, Math.min(380, width * 0.8)))

  const layout = useMemo(() => {
    if (width <= 0) return []
    const sized = groups
      .map((g) => {
        const items = g.items.filter((i) => i.value > 0).sort((a, b) => b.value - a.value)
        return { name: g.name, items, value: items.reduce((s, i) => s + i.value, 0) }
      })
      .filter((g) => g.value > 0)
      .sort((a, b) => b.value - a.value)
    return squarify(sized, { x: 0, y: 0, w: width, h: height }).map(({ item, rect }) => {
      const head = rect.h > HEADER_PX * 3 && rect.w > 40 ? HEADER_PX : 0
      const inner = { x: rect.x + 1, y: rect.y + head + 1, w: rect.w - 2, h: rect.h - head - 2 }
      return { group: item, rect, head, tiles: squarify(item.items, inner) }
    })
  }, [groups, width, height])

  const marks = [-full, -full / 3, 0, full / 3, full]

  return (
    <div className="hm-wrap">
      <div className="hm-bar">
        <button type="button" className="hm-title" onClick={() => setOpen(!open)}>
          <span>{open ? '▾' : '▸'}</span> {t('hmTitle')} · {title}
        </button>
        {open && controls}
      </div>
      {open && (
        <>
          <div className="hm-map" ref={hostRef} style={{ height }}>
            {layout.map(({ group, rect, head, tiles }) => (
              <div key={group.name}>
                {head > 0 && (
                  <div
                    className="hm-sector"
                    style={{ left: rect.x, top: rect.y, width: rect.w, height: head }}
                  >
                    {group.name}
                  </div>
                )}
                {tiles.map(({ item, rect: r }) => (
                  <button
                    type="button"
                    key={item.key}
                    className="hm-tile"
                    style={{
                      left: r.x,
                      top: r.y,
                      width: Math.max(0, r.w - 1),
                      height: Math.max(0, r.h - 1),
                      background: colorOf(item.pct, full)
                    }}
                    title={item.tip}
                    onClick={item.onOpen}
                    onContextMenu={(e) => {
                      e.preventDefault()
                      item.onMenu?.(e)
                    }}
                  >
                    {r.w > 34 && r.h > 22 && (
                      <>
                        <b>{item.label}</b>
                        {r.h > 34 && <span>{formatPercent(item.pct)}</span>}
                      </>
                    )}
                  </button>
                ))}
              </div>
            ))}
            {layout.length === 0 && (
              <div className="hm-empty wl-hint small">
                {state.error ?? t(state.data ? 'hmNoData' : 'loading')}
              </div>
            )}
          </div>
          <div className="hm-legend">
            <span>{legend ?? t('hmLegend')}</span>
            {marks.map((m) => (
              <i key={m} style={{ background: colorOf(m, full) }}>
                {m === 0 ? '0' : `${m > 0 ? '+' : '−'}${Math.abs(Math.round(m * 10) / 10)}%`}
              </i>
            ))}
          </div>
          {state.old !== null && (
            <div
              className="cb-src cb-old"
              title={state.error ?? (isOnline() ? undefined : t('offlineNote'))}
            >
              {t('keptOld').replace('{time}', formatNewsTime(state.old))}
            </div>
          )}
        </>
      )}
    </div>
  )
}

export default TreemapView
