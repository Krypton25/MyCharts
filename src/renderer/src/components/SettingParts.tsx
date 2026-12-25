import ColorInput from './ColorInput'

// Building blocks of the Settings pages: a named row, a card to choose from (picture above, word below)

interface SettingRowProps {
  label: React.ReactNode // left column: a name, or the checkbox that turns the row on
  title?: string
  off?: boolean // the option is off: its choices are dimmed (still usable, a click turns it on)
  children: React.ReactNode
}

export function SettingRow({ label, title, off, children }: SettingRowProps): React.JSX.Element {
  return (
    <div className="set-row" title={title}>
      <div className="set-row-name">{label}</div>
      <div className={'set-row-body' + (off ? ' off' : '')}>{children}</div>
    </div>
  )
}

interface CardProps {
  on: boolean
  label: string
  title?: string
  onClick: () => void
  children: React.ReactNode // the picture
}

export function Card({ on, label, title, onClick, children }: CardProps): React.JSX.Element {
  return (
    <button
      type="button"
      className={'set-card' + (on ? ' on' : '')}
      aria-pressed={on}
      title={title}
      onClick={onClick}
    >
      {children}
      <span>{label}</span>
    </button>
  )
}

interface SwatchButtonProps {
  on: boolean
  title: string
  onClick: () => void
  children: React.ReactNode
}

// Small square button of a row of styles, widths or colours
export function SwatchButton({
  on,
  title,
  onClick,
  children
}: SwatchButtonProps): React.JSX.Element {
  return (
    <button
      type="button"
      className={'ap-grid-btn' + (on ? ' on' : '')}
      aria-pressed={on}
      title={title}
      onClick={onClick}
    >
      {children}
    </button>
  )
}

interface ColorFieldProps {
  label?: string
  title?: string
  value: string
  onChange: (v: string) => void
}

export function ColorField({ label, title, value, onChange }: ColorFieldProps): React.JSX.Element {
  return (
    <span className="set-color" title={title}>
      <ColorInput value={value} title={title ?? label} onChange={onChange} />
      {label && <span>{label}</span>}
    </span>
  )
}

interface SliderProps {
  value: number
  min: number
  max: number
  step: number
  unit: string
  onChange: (v: number) => void
}

export function Slider({ value, unit, onChange, ...range }: SliderProps): React.JSX.Element {
  return (
    <>
      <input
        type="range"
        {...range}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
      />
      <span className="scale-value">
        {value}
        {unit}
      </span>
    </>
  )
}
