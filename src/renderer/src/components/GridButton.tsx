import { t, type TextKey } from '../i18n'
import { GRID_PRESETS, type SyncFlags } from '../lib/layoutState'
import { usePopover } from '../lib/usePopover'

// Mini pictogram of a grid (cols x rows). Outlined in the top bar so it reads as an icon, filled in the menu
// where it shows which shape is in use.
function GridIcon({
  cols,
  rows,
  filled = false
}: {
  cols: number
  rows: number
  filled?: boolean
}): React.JSX.Element {
  const w = 20
  const h = 16
  const gap = filled ? 1.5 : 2
  const cw = (w - gap * (cols - 1)) / cols
  const ch = (h - gap * (rows - 1)) / rows
  const cells: React.JSX.Element[] = []
  for (let r = 0; r < rows; r++)
    for (let c = 0; c < cols; c++)
      cells.push(
        <rect
          key={`${r}-${c}`}
          x={c * (cw + gap) + (filled ? 0 : 0.6)}
          y={r * (ch + gap) + (filled ? 0 : 0.6)}
          width={Math.max(1, cw - (filled ? 0 : 1.2))}
          height={Math.max(1, ch - (filled ? 0 : 1.2))}
          rx="1.5"
          fill={filled ? 'currentColor' : 'none'}
          fillOpacity={filled ? 0.85 : 0}
          stroke={filled ? 'none' : 'currentColor'}
          strokeWidth="1.3"
        />
      )
  return (
    <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} aria-hidden>
      {cells}
    </svg>
  )
}

const SYNC_ROWS: { key: keyof SyncFlags; label: TextKey }[] = [
  { key: 'symbol', label: 'syncSymbol' },
  { key: 'interval', label: 'syncInterval' },
  { key: 'crosshair', label: 'syncCrosshair' },
  { key: 'time', label: 'syncTime' },
  { key: 'range', label: 'syncRange' }
]

interface GridButtonProps {
  cols: number
  rows: number
  onPick: (cols: number, rows: number) => void
  sync: SyncFlags
  onSync: (patch: Partial<SyncFlags>) => void
}

// Top bar button + quick menu to choose how many charts are shown
function GridButton({ cols, rows, onPick, sync, onSync }: GridButtonProps): React.JSX.Element {
  const { open, setOpen, ref, popRef } = usePopover()
  const tip = `${t('gridTip')} (${cols} × ${rows})`
  return (
    <div className="ct-menu" ref={ref}>
      <button
        className="ct-btn"
        title={tip}
        aria-label={tip}
        aria-expanded={open}
        onClick={() => setOpen(!open)}
      >
        <GridIcon cols={cols} rows={rows} />
        <span className="ct-caret">▾</span>
      </button>
      {open && (
        <div ref={popRef} className="ct-pop grid-pop">
          <div className="ct-group">{t('gridTitle')}</div>
          {GRID_PRESETS.map((p) => (
            <button
              key={`${p.cols}x${p.rows}`}
              className={'ct-item' + (p.cols === cols && p.rows === rows ? ' on' : '')}
              onClick={() => {
                onPick(p.cols, p.rows)
                setOpen(false)
              }}
            >
              <GridIcon cols={p.cols} rows={p.rows} filled />
              <span>{p.cols === 1 && p.rows === 1 ? t('gridOne') : `${p.cols} × ${p.rows}`}</span>
            </button>
          ))}
          <div className="lm-sync">
            <div className="ct-group">{t('syncTitle')}</div>
            {SYNC_ROWS.map((r) => (
              <label key={r.key} className="lm-check">
                <input
                  type="checkbox"
                  checked={sync[r.key]}
                  onChange={(e) => onSync({ [r.key]: e.target.checked })}
                />
                <span>{t(r.label)}</span>
              </label>
            ))}
            {cols * rows === 1 && <div className="lm-empty">{t('syncSingle')}</div>}
          </div>
        </div>
      )}
    </div>
  )
}

export default GridButton
