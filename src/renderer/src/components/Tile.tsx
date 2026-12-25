// One figure of a report: its name, its value (green / red when `tone` is given), and what goes under it
function Tile({
  label,
  tip,
  value,
  tone,
  children
}: {
  label: string
  tip?: string
  value?: string
  tone?: number | null
  children?: React.ReactNode
}): React.JSX.Element {
  return (
    <div className="oc-tile" title={tip}>
      <span className="oc-label">{label}</span>
      {value !== undefined && (
        <b className={tone ? (tone > 0 ? 'up' : 'down') : undefined}>{value}</b>
      )}
      {children}
    </div>
  )
}

export default Tile
