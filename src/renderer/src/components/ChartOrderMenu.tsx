import { useLayoutEffect, useMemo, useRef, useState } from 'react'
import { useDismiss } from '../lib/useDismiss'
import { createPortal } from 'react-dom'
import { usePref } from '../lib/usePref'
import { symbolLabel } from '../lib/symbolLabel'
import { formatPrice, parseNumber } from '../lib/format'
import { t } from '../i18n'
import { runAction } from '../lib/actions'
import type { SettingsBlock } from '../lib/settingsBlocks'
import SettingsItem from './SettingsItem'
import { changePaper, placeMarketOrder } from '../lib/paperOrder'
import { sanitizePaper, type PaperState } from '../../../shared/paper'
import { BellIcon } from './Icons'
import OrderTermsFields, { DEFAULT_TERMS, termsOf } from './OrderTermsFields'

interface Props {
  x: number // position inside the chart (pixels from its top-left corner)
  y: number
  anchor: HTMLElement | null // the chart: the menu stays inside it
  target?: { providerId: string; symbol: string } // symbol a paper order would trade (none: no order part)
  price: number | null // price under the click (null below the price pane)
  block: SettingsBlock // settings of what was clicked: a candle, a price line, else the background
  onAlert: (price: number) => void
  onHome: () => void
  close: () => void
}

const EMPTY_TARGET = { providerId: '', symbol: '' }

// Right-click on the chart: an alert at the price clicked, Home (reset the view), Style (Settings > Appearance), the settings of what was clicked, then buy or sell this symbol in
// one of the paper trading portfolios, at the market price. Every order asks the source for a fresh quote at that
// moment: there is no way to pick a price on the chart.
// The menu is drawn at the end of the page (above the side panels) and kept inside the chart area.
function ChartOrderMenu({
  x,
  y,
  anchor,
  target,
  price,
  block,
  onAlert,
  onHome,
  close
}: Props): React.JSX.Element {
  const { providerId, symbol } = target ?? EMPTY_TARGET
  const ref = useRef<HTMLDivElement>(null)
  const [busy, setBusy] = useState(false)
  const [pos, setPos] = useState<{ left: number; top: number } | null>(null)
  const [raw] = usePref<PaperState>('paper', sanitizePaper(null))
  const state = useMemo(() => sanitizePaper(raw), [raw])
  const [pid, setPid] = useState(state.active)
  const [terms, setTerms] = useState(DEFAULT_TERMS)
  const [size, setSize] = useState('1000')
  const [msg, setMsg] = useState<string | null>(null)
  const pf = state.portfolios.find((p) => p.id === pid) ?? state.portfolios[0]

  useDismiss(ref, true, close)

  // Inside the chart: where it was clicked, pushed back in if it would overflow the chart area
  useLayoutEffect(() => {
    const el = ref.current
    if (!el) return
    const r =
      anchor?.getBoundingClientRect() ?? new DOMRect(0, 0, window.innerWidth, window.innerHeight)
    const w = el.offsetWidth
    const h = el.offsetHeight
    const left = Math.max(r.left + 4, Math.min(r.left + x, r.right - w - 4))
    const top = Math.max(r.top + 4, Math.min(r.top + y, r.bottom - h - 4))
    setPos((p) => (p && p.left === left && p.top === top ? p : { left, top }))
  }, [anchor, x, y, busy])

  const place = async (side: 'buy' | 'sell'): Promise<void> => {
    const value = parseNumber(size)
    if (value === null || !(value > 0)) return setMsg(t('paperNeedSize'))
    setBusy(true)
    const problem = await placeMarketOrder(pf, {
      providerId,
      symbol,
      side,
      value,
      ...termsOf(terms)
    })
    if (!problem && pf.id !== state.active) await changePaper((cur) => ({ ...cur, active: pf.id })) // its marks show on the chart
    setBusy(false)
    if (problem) setMsg(problem)
    else close()
  }

  return createPortal(
    <div
      ref={ref}
      className="axis-menu chart-order-menu"
      style={{ left: pos?.left ?? -9999, top: pos?.top ?? -9999 }}
      onContextMenu={(e) => e.preventDefault()}
    >
      {price !== null && (
        <button
          type="button"
          className="axis-menu-item"
          onClick={() => {
            onAlert(price)
            close()
          }}
        >
          <span className="axis-menu-check">
            <BellIcon />
          </span>
          {t('chartMenuAlert').replace('{p}', formatPrice(price))}
        </button>
      )}
      <button
        type="button"
        className="axis-menu-item"
        onClick={() => {
          onHome()
          close()
        }}
      >
        <span className="axis-menu-check">⇥</span>
        {t('chartMenuHome')}
      </button>
      <button
        type="button"
        className="axis-menu-item"
        onClick={() => {
          runAction('settings:appearance')
          close()
        }}
      >
        <span className="axis-menu-check">🎨&#xFE0E;</span>
        {t('chartMenuStyle')}
      </button>
      <SettingsItem look="chart" block={block} close={close} />
      {target && (
        <>
          <div className="axis-menu-sep" />
          <div className="axis-menu-title">
            {t('chartOrderTitle').replace('{s}', symbolLabel(providerId, symbol))}
          </div>
          <label className="al-field">
            <span>{t('chartOrderPortfolio')}</span>
            <select className="tf-select" value={pf.id} onChange={(e) => setPid(e.target.value)}>
              {state.portfolios.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
          </label>
          <div className="paper-order">
            <OrderTermsFields value={terms} onChange={setTerms} />
          </div>
          <label className="al-field">
            <span>{t('chartOrderSize')}</span>
            <input
              className="wl-input"
              inputMode="decimal"
              value={size}
              onChange={(e) => setSize(e.target.value)}
            />
          </label>
          <div className="wl-hint small">{t('chartOrderFill')}</div>
          <div className="paper-order">
            <button className="pill up-btn" disabled={busy} onClick={() => void place('buy')}>
              {t('paperBuy')}
            </button>
            <button className="pill down-btn" disabled={busy} onClick={() => void place('sell')}>
              {t(terms.kind === 'perp' ? 'paperShort' : 'paperSell')}
            </button>
          </div>
          {msg && <div className="srv-warn">{msg}</div>}
        </>
      )}
    </div>,
    document.body
  )
}

export default ChartOrderMenu
