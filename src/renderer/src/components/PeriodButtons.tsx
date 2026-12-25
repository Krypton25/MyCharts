// The periods of a map, right of its title
function PeriodButtons<T extends string>({
  value,
  options,
  onChange
}: {
  value: T
  options: readonly { id: T; label: string }[]
  onChange: (id: T) => void
}): React.JSX.Element {
  return (
    <span className="hm-periods">
      {options.map((p) => (
        <button
          key={p.id}
          type="button"
          className={p.id === value ? 'active' : ''}
          aria-pressed={p.id === value}
          onClick={() => onChange(p.id)}
        >
          {p.label}
        </button>
      ))}
    </span>
  )
}

export default PeriodButtons
