import { useState } from 'react'
import { t } from '../i18n'

interface SettingHeaderProps {
  title: string
  info?: string | string[] // explanations: hidden behind the ⓘ button, shown in a small card
  className?: string // look of the title line (a panel's section title instead of a settings label)
  children?: React.ReactNode // after the ⓘ button
}

// Title of a settings group with an ⓘ button that unfolds the explanations (keeps the dialog light)
function SettingHeader({
  title,
  info,
  className = 'setting-label',
  children
}: SettingHeaderProps): React.JSX.Element {
  const [open, setOpen] = useState(false)
  const lines = info === undefined ? [] : Array.isArray(info) ? info : [info]
  return (
    <>
      <div className={`${className} setting-head`}>
        <span>{title}</span>
        {lines.length > 0 && (
          <button
            type="button"
            className={'info-btn' + (open ? ' on' : '')}
            title={t('infoShow')}
            aria-expanded={open}
            onClick={() => setOpen((v) => !v)}
          >
            i
          </button>
        )}
        {children}
      </div>
      {open && (
        <div className="info-card">
          {lines.map((l, i) => (
            <p key={i}>{l}</p>
          ))}
        </div>
      )}
    </>
  )
}

export default SettingHeader
