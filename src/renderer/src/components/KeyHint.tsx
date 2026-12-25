// The key of a button, very small and faded: under a timeframe, in the corner of a favorite drawing tool.
// Hidden from screen readers (the tooltip names the key) and on touch screens (no keyboard).
function KeyHint({ label }: { label: string | undefined }): React.JSX.Element | null {
  return label ? (
    <span className="key-hint" aria-hidden="true">
      {label}
    </span>
  ) : null
}

export default KeyHint
