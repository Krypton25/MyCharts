interface SegmentedProps<T extends string | number> {
  value: T | null
  options: readonly { value: T; label: React.ReactNode; title?: string; disabled?: boolean }[]
  onChange: (value: T) => void
  className?: string
}

// A row of buttons, one of them pressed
function Segmented<T extends string | number>({
  value,
  options,
  onChange,
  className = ''
}: SegmentedProps<T>): React.JSX.Element {
  return (
    <div className={`segmented ${className}`}>
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          className={'seg-btn' + (o.value === value ? ' active' : '')}
          aria-pressed={o.value === value}
          title={o.title}
          disabled={o.disabled}
          onClick={() => onChange(o.value)}
        >
          {o.label}
        </button>
      ))}
    </div>
  )
}

export default Segmented
