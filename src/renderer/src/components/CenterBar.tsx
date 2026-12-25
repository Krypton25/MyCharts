// Bar from the middle: to the right for a gain, to the left for a loss; full at ±`span`
function CenterBar({
  value,
  span,
  className = 'rot-bar'
}: {
  value: number | null
  span: number
  className?: string
}): React.JSX.Element {
  return (
    <span className={className}>
      {value !== null && (
        <i
          className={value < 0 ? 'down' : 'up'}
          style={{
            width: `${Math.min(1, Math.abs(value) / span) * 50}%`,
            [value < 0 ? 'right' : 'left']: '50%'
          }}
        />
      )}
    </span>
  )
}

export default CenterBar
