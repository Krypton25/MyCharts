import { useEffect, useRef, useState } from 'react'
import { parseNumber } from '../lib/format'

interface Props {
  value: number | null | undefined
  onChange: (v: number) => void
  onEmpty?: () => void // the box may be emptied (no value); without it an emptied box takes its value back
  min?: number
  max?: number
  integer?: boolean
  step?: number // arrows up and down
  onEnter?: () => void
  width?: number
  className?: string
  placeholder?: string
  title?: string
  disabled?: boolean
}

const textOf = (v: number | null | undefined): string =>
  v === null || v === undefined ? '' : String(v)

// A number box that keeps what is typed: every valid number is passed on at once (within its limits, a decimal comma
// understood), but the text is only rewritten from `value` when the box is not being typed in, so a limited or rounded
// value (a length of at least 2, say) never fights the keystrokes. On blur or Enter the box shows the value really kept.
export default function NumberInput({
  value,
  onChange,
  onEmpty,
  min = -Infinity,
  max = Infinity,
  integer = false,
  step = 1,
  onEnter,
  width = 70,
  className = 'wl-input',
  placeholder,
  title,
  disabled
}: Props): React.JSX.Element {
  const [text, setText] = useState(textOf(value))
  const focused = useRef(false)
  useEffect(() => {
    if (!focused.current) setText(textOf(value))
  }, [value])
  const kept = (v: number): number => Math.min(max, Math.max(min, integer ? Math.round(v) : v))
  const type = (next: string): void => {
    setText(next)
    if (next.trim() === '') return onEmpty?.()
    const v = parseNumber(next)
    if (v !== null) onChange(kept(v))
  }
  return (
    <input
      className={className}
      style={{ width }}
      inputMode="decimal"
      value={text}
      placeholder={placeholder}
      title={title}
      disabled={disabled}
      onFocus={() => {
        focused.current = true
      }}
      onBlur={() => {
        focused.current = false
        setText(textOf(value))
      }}
      onKeyDown={(e) => {
        if (e.key === 'Enter') {
          e.currentTarget.blur()
          onEnter?.()
        }
        if (e.key !== 'ArrowUp' && e.key !== 'ArrowDown') return
        e.preventDefault()
        const from = parseNumber(text) ?? value ?? 0
        const next = kept(from + (e.key === 'ArrowUp' ? step : -step))
        type(String(Number(next.toPrecision(12))))
      }}
      onChange={(e) => type(e.target.value)}
    />
  )
}
