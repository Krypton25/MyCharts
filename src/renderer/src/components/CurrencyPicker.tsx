import { useEffect, useMemo, useState } from 'react'
import { t } from '../i18n'
import { usePopover } from '../lib/usePopover'
import { CURRENCIES, DEFAULT_FAVORITE_CURRENCIES, currencyName } from '../lib/useCurrency'
import { usePref } from '../lib/usePref'

interface Props {
  base: string // currency the source quotes this symbol in
  value: string | null // null = as quoted
  onChange: (code: string | null) => void
  busy?: boolean
}

// Button at the top of the price axis: which currency the chart is drawn in, as on TradingView.
// Favourites are starred and kept per profile; the rest of the list is searchable.
function CurrencyPicker({ base, value, onChange, busy }: Props): React.JSX.Element {
  const { open, setOpen, ref, popRef } = usePopover()
  const [favorites, setFavorites] = usePref<string[]>(
    'currencyFavorites',
    DEFAULT_FAVORITE_CURRENCIES
  )
  const [query, setQuery] = useState('')
  useEffect(() => {
    if (!open) setQuery('')
  }, [open])

  const current = value ?? base
  const q = query.trim().toUpperCase()
  const list = useMemo(
    () =>
      CURRENCIES.filter((c) => q === '' || c.code.includes(q) || c.name.toUpperCase().includes(q)),
    [q]
  )
  const stars = useMemo(() => list.filter((c) => favorites.includes(c.code)), [list, favorites])
  const others = useMemo(() => list.filter((c) => !favorites.includes(c.code)), [list, favorites])

  const toggleStar = (code: string): void =>
    setFavorites(
      favorites.includes(code) ? favorites.filter((c) => c !== code) : [...favorites, code]
    )

  const row = (code: string): React.JSX.Element => (
    <div key={code} className={'cur-row' + (current === code ? ' on' : '')}>
      <button
        className="cur-star"
        title={t('curFavorite')}
        onClick={(e) => {
          e.stopPropagation()
          toggleStar(code)
        }}
      >
        {favorites.includes(code) ? '★' : '☆'}
      </button>
      <button
        className="cur-pick"
        onClick={() => {
          onChange(code === base ? null : code)
          setOpen(false)
        }}
      >
        <b>{code}</b> <span>{currencyName(code)}</span>
      </button>
    </div>
  )

  return (
    <div className="cur-picker" ref={ref}>
      <button
        className={'axis-btn' + (value !== null ? ' active' : '') + (busy === true ? ' busy' : '')}
        onClick={() => setOpen(!open)}
        title={t('curTip')}
      >
        {current}
      </button>
      {open && (
        <div className="ct-pop cur-pop" ref={popRef}>
          <input
            className="wl-input"
            autoFocus
            placeholder={t('curSearch')}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
          {value !== null && (
            <button
              className="ct-item"
              onClick={() => {
                onChange(null)
                setOpen(false)
              }}
            >
              {t('curOriginal').replace('{v}', base)}
            </button>
          )}
          {stars.length > 0 && <div className="ct-group">{t('curFavorites')}</div>}
          {stars.map((c) => row(c.code))}
          {others.length > 0 && <div className="ct-group">{t('curAll')}</div>}
          {others.map((c) => row(c.code))}
          <div className="ct-note">{t('curNote')}</div>
        </div>
      )}
    </div>
  )
}

export default CurrencyPicker
