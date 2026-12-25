import { useMemo } from 'react'
import { t } from '../i18n'
import { usePopover } from '../lib/usePopover'
import {
  SYSTEM,
  applyLocaleSettings,
  resolvedTimeZone,
  systemTimeZone,
  timeZoneChoices,
  useLocaleSettings,
  zoneLabel
} from '../lib/localeSettings'

// Zones worth having at hand, before the full list
const COMMON = [
  'America/New_York',
  'America/Chicago',
  'America/Denver',
  'America/Los_Angeles',
  'America/Toronto',
  'America/Sao_Paulo',
  'UTC',
  'Europe/London',
  'Europe/Paris',
  'Europe/Zurich',
  'Europe/Moscow',
  'Asia/Dubai',
  'Asia/Kolkata',
  'Asia/Shanghai',
  'Asia/Tokyo',
  'Asia/Singapore',
  'Australia/Sydney'
]

// The zone the chart writes its times in, shown in the corner of the axes and changed on the spot.
function ZonePicker({ width }: { width: number }): React.JSX.Element {
  const locale = useLocaleSettings()
  const { open, setOpen, ref, popRef } = usePopover()
  const all = useMemo(() => timeZoneChoices().filter((z) => !COMMON.includes(z)), [])
  const current = resolvedTimeZone()
  const pick = (zone: string): void => {
    applyLocaleSettings({ timeZone: zone })
    setOpen(false)
  }
  return (
    <div className="axis-zone" style={{ width }} ref={ref} data-settings="region axis">
      <button
        className="axis-zone-btn"
        title={`${current} — ${t('setTimeZone')}`}
        onClick={() => setOpen(!open)}
      >
        {zoneLabel()}
      </button>
      {open && (
        <div className="ct-pop zone-pop" ref={popRef}>
          <button
            className={'ct-item' + (locale.timeZone === SYSTEM ? ' on' : '')}
            onClick={() => pick(SYSTEM)}
          >
            {t('setSystem').replace('{v}', systemTimeZone())}
          </button>
          <div className="ct-group">{t('zoneCommon')}</div>
          {COMMON.map((z) => (
            <button
              key={z}
              className={'ct-item' + (locale.timeZone === z ? ' on' : '')}
              onClick={() => pick(z)}
            >
              {z}
            </button>
          ))}
          <div className="ct-group">{t('zoneAll')}</div>
          {all.map((z) => (
            <button
              key={z}
              className={'ct-item' + (locale.timeZone === z ? ' on' : '')}
              onClick={() => pick(z)}
            >
              {z}
            </button>
          ))}
        </div>
      )}
    </div>
  )
}

export default ZonePicker
