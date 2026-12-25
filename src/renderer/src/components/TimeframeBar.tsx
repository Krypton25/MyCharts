import { useRef, useState } from 'react'
import { useDismiss } from '../lib/useDismiss'
import { useKeepInView } from '../lib/useKeepInView'
import { t } from '../i18n'
import NumberInput from './NumberInput'
import {
  ALL_TIMEFRAMES,
  TIMEFRAME_GROUPS,
  timeframeLabel,
  timeframeSeconds
} from '../lib/timeframes'
import { customSeconds } from '../../../shared/timeframes'
import { usePref } from '../lib/usePref'
import { commandOf, useShortcutsVersion } from '../lib/keymap'
import { withKeys } from '../lib/shortcutHints'
import KeyHint from './KeyHint'
import {
  MAX_QUICK_KEYS,
  TF_QUICK_KEYS,
  DEFAULT_QUICK_KEYS,
  digitAt,
  cleanQuickKeys
} from '../lib/tfQuickKeys'
import type { Timeframe } from '../../../shared/types'

// Default favorites (pinned in the top bar); every timeframe is in the menu of the arrow
const DEFAULT_FAVORITES: Timeframe[] = ['1m', '5m', '15m', '1h', '4h', '1d', '1w', '1M']
const DEFAULT_MAX_FAVORITES = 12
const MAX_FAVORITES_LIMIT = 30 // the setting of the menu goes up to this

const cleanMax = (raw: unknown): number =>
  typeof raw === 'number' && Number.isFinite(raw)
    ? Math.max(1, Math.min(MAX_FAVORITES_LIMIT, Math.round(raw)))
    : DEFAULT_MAX_FAVORITES

interface TimeframeBarProps {
  value: Timeframe
  isSupported: (tf: Timeframe) => boolean
  onChange: (tf: Timeframe) => void
}

// Custom timeframes saved by the user (persisted in the profile), kept clean on read
const cleanCustoms = (raw: unknown): string[] =>
  Array.isArray(raw)
    ? raw
        .filter(
          (x): x is string =>
            typeof x === 'string' &&
            customSeconds(x) !== null &&
            !ALL_TIMEFRAMES.includes(x as Timeframe)
        )
        .slice(0, 30)
    : []

const cleanFavorites = (raw: unknown, customs: string[], max: number): Timeframe[] =>
  Array.isArray(raw)
    ? [
        ...new Set(
          raw.filter(
            (x): x is Timeframe =>
              typeof x === 'string' &&
              (ALL_TIMEFRAMES.includes(x as Timeframe) || customs.includes(x))
          )
        )
      ]
        .slice(0, max)
        .sort((a, b) => timeframeSeconds(a) - timeframeSeconds(b))
    : DEFAULT_FAVORITES

function TimeframeBar({ value, isSupported, onChange }: TimeframeBarProps): React.JSX.Element {
  const [open, setOpen] = useState(false)
  const [savedCustoms, setSavedCustoms] = usePref<string[]>('customTimeframes', [])
  const customs = cleanCustoms(savedCustoms)
  const [savedFavorites, setSavedFavorites] = usePref<Timeframe[]>(
    'favoriteTimeframes',
    DEFAULT_FAVORITES
  )
  const [savedMax, setSavedMax] = usePref<number>('maxFavoriteTimeframes', DEFAULT_MAX_FAVORITES)
  const maxFavorites = cleanMax(savedMax)
  const favorites = cleanFavorites(savedFavorites, customs, maxFavorites)
  const toggleFavorite = (tf: Timeframe): void =>
    setSavedFavorites(
      favorites.includes(tf) ? favorites.filter((f) => f !== tf) : favorites.concat(tf)
    )
  const star = (tf: Timeframe): React.JSX.Element => {
    const on = favorites.includes(tf)
    const full = !on && favorites.length >= maxFavorites
    return (
      <button
        type="button"
        className={'tfbar-star' + (on ? ' on' : '')}
        disabled={full}
        title={full ? t('tfFavFull') : t(on ? 'tfFavRemove' : 'tfFavAdd')}
        onClick={() => toggleFavorite(tf)}
      >
        {on ? '★' : '☆'}
      </button>
    )
  }
  // Keys 1 to 9, then 0: a small circle per timeframe; picked ones show their number, numbered from the shortest
  const [savedQuick, setSavedQuick] = usePref<Timeframe[]>(TF_QUICK_KEYS, DEFAULT_QUICK_KEYS)
  const quick = cleanQuickKeys(savedQuick)
  useShortcutsVersion() // a digit given to another command (Settings > Shortcuts) no longer picks a timeframe
  const digitOf = (tf: Timeframe): string | undefined => {
    const i = quick.indexOf(tf)
    const digit = i < 0 ? undefined : digitAt(i)
    return digit !== undefined && commandOf(digit) === undefined ? digit : undefined
  }
  const slot = (tf: Timeframe): React.JSX.Element => {
    const i = quick.indexOf(tf)
    const full = i < 0 && quick.length >= MAX_QUICK_KEYS
    return (
      <button
        type="button"
        className={'tfbar-key' + (i >= 0 ? ' on' : '')}
        disabled={full}
        title={
          full
            ? t('tfKeyFull')
            : i >= 0
              ? t('tfKeyRemove').replace('{n}', digitAt(i))
              : t('tfKeyAdd').replace('{n}', digitAt(cleanQuickKeys(quick.concat(tf)).indexOf(tf)))
        }
        onClick={() =>
          setSavedQuick(cleanQuickKeys(i >= 0 ? quick.filter((x) => x !== tf) : quick.concat(tf)))
        }
      >
        {i >= 0 ? digitAt(i) : ''}
      </button>
    )
  }
  const [num, setNum] = useState('')
  const [unit, setUnit] = useState<'m' | 'h' | 'd'>('m')
  const candidate = `${Math.floor(Number(num))}${unit}`
  const candidateOk = num !== '' && Number(num) >= 1 && customSeconds(candidate) !== null
  const candidateKnown =
    ALL_TIMEFRAMES.includes(candidate as Timeframe) || customs.includes(candidate)
  const addCustom = (): void => {
    if (!candidateOk) return
    if (!candidateKnown) setSavedCustoms(customs.concat(candidate))
    setNum('')
    pick(candidate as Timeframe)
  }
  const removeCustom = (tf: string): void => {
    setSavedCustoms(customs.filter((c) => c !== tf))
    if (favorites.includes(tf as Timeframe)) setSavedFavorites(favorites.filter((f) => f !== tf))
    if (quick.includes(tf as Timeframe)) setSavedQuick(quick.filter((f) => f !== tf))
  }
  const wrapRef = useRef<HTMLDivElement>(null)

  const menuRef = useRef<HTMLDivElement>(null)
  useDismiss(wrapRef, open, () => setOpen(false))
  useKeepInView(menuRef, open)

  const pick = (tf: Timeframe): void => {
    setOpen(false)
    if (tf !== value) onChange(tf)
  }

  return (
    <div className="tfbar" ref={wrapRef}>
      {favorites.map((tf) => (
        <button
          key={tf}
          type="button"
          className={'tfbar-btn' + (tf === value ? ' on' : '')}
          disabled={!isSupported(tf)}
          title={withKeys(timeframeLabel(tf), digitOf(tf))}
          onClick={() => pick(tf)}
        >
          <KeyHint label={digitOf(tf)} />
          {timeframeLabel(tf)}
        </button>
      ))}
      {!favorites.includes(value) && (
        <button type="button" className="tfbar-btn on" onClick={() => setOpen((o) => !o)}>
          <KeyHint label={digitOf(value)} />
          {timeframeLabel(value)}
        </button>
      )}
      <div className="tfbar-more">
        <button
          type="button"
          className={'tfbar-btn tfbar-arrow' + (open ? ' open' : '')}
          title={t('tfAll')}
          onClick={() => setOpen((o) => !o)}
        >
          ▾
        </button>
        {open && (
          <div className="tfbar-menu" ref={menuRef}>
            {TIMEFRAME_GROUPS.map((group) => (
              <div key={group.labelKey}>
                <div className="tfbar-group">{t(group.labelKey)}</div>
                {group.items.map((tf) => (
                  <div key={tf.value} className="tfbar-custom-row">
                    {slot(tf.value)}
                    {star(tf.value)}
                    <button
                      type="button"
                      className={'tfbar-item' + (tf.value === value ? ' on' : '')}
                      disabled={!isSupported(tf.value)}
                      onClick={() => pick(tf.value)}
                    >
                      {tf.label}
                    </button>
                  </div>
                ))}
              </div>
            ))}
            <div className="tfbar-group">{t('tfCustom')}</div>
            {customs.map((tf) => (
              <div key={tf} className="tfbar-custom-row">
                {slot(tf as Timeframe)}
                {star(tf as Timeframe)}
                <button
                  type="button"
                  className={'tfbar-item' + (tf === value ? ' on' : '')}
                  disabled={!isSupported(tf as Timeframe)}
                  title={isSupported(tf as Timeframe) ? undefined : t('tfCustomBad')}
                  onClick={() => pick(tf as Timeframe)}
                >
                  {timeframeLabel(tf as Timeframe)}
                </button>
                <button
                  type="button"
                  className="tfbar-custom-x"
                  title={t('tfCustomRemove')}
                  onClick={() => removeCustom(tf)}
                >
                  ×
                </button>
              </div>
            ))}
            <div className="tfbar-custom-add" title={t('tfCustomHint')}>
              <input
                className="tfbar-custom-num"
                inputMode="numeric"
                value={num}
                placeholder="7"
                onChange={(e) => setNum(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') addCustom()
                }}
              />
              <select
                className="tfbar-custom-unit"
                value={unit}
                onChange={(e) => setUnit(e.target.value as 'm' | 'h' | 'd')}
              >
                <option value="m">{t('tfUnitMin')}</option>
                <option value="h">{t('tfUnitHour')}</option>
                <option value="d">{t('tfUnitDay')}</option>
              </select>
              <button
                type="button"
                className="tfbar-custom-plus"
                disabled={!candidateOk || !isSupported(candidate as Timeframe)}
                title={
                  candidateOk && !isSupported(candidate as Timeframe)
                    ? t('tfCustomBad')
                    : t('tfCustomAdd')
                }
                onClick={addCustom}
              >
                +
              </button>
            </div>
            <label className="tfbar-max">
              {t('tfFavMax')}
              <NumberInput
                className=""
                width={48}
                integer
                min={1}
                max={MAX_FAVORITES_LIMIT}
                value={maxFavorites}
                onChange={(v) => setSavedMax(cleanMax(v))}
              />
            </label>
          </div>
        )}
      </div>
    </div>
  )
}

export default TimeframeBar
