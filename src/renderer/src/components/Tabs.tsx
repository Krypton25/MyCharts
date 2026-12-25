interface Props<T extends string> {
  value: T
  options: readonly { value: T; label: string; title?: string }[]
  onChange: (value: T) => void
  className?: string
}

// The tabs of a panel
function Tabs<T extends string>({
  value,
  options,
  onChange,
  className
}: Props<T>): React.JSX.Element {
  return (
    <div className={'lm-tabs' + (className ? ` ${className}` : '')} role="tablist">
      {options.map((o) => (
        <button
          key={o.value}
          role="tab"
          aria-selected={o.value === value}
          className={o.value === value ? 'on' : ''}
          title={o.title}
          onClick={() => onChange(o.value)}
        >
          {o.label}
        </button>
      ))}
    </div>
  )
}

export default Tabs
