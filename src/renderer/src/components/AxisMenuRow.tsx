// One line of the menus of the price axes: a mark, a text
function AxisMenuRow({
  checked = false,
  mark = '✓',
  label,
  title,
  onClick
}: {
  checked?: boolean
  mark?: string
  label: string
  title?: string
  onClick: () => void
}): React.JSX.Element {
  return (
    <button type="button" className="axis-menu-item" title={title} onClick={onClick}>
      <span className="axis-menu-check">{checked ? mark : ''}</span>
      {label}
    </button>
  )
}

export default AxisMenuRow
