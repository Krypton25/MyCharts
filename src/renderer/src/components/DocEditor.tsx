import { useRef } from 'react'
import { t, type TextKey } from '../i18n'
import { DOC_COLORS, MAX_DOC, formatEdit, type DocEdit, type DocFormat } from '../lib/scriptDoc'
import { DocText } from './ScriptDoc'

const BUTTONS: { format: DocFormat; label: React.ReactNode; tip: TextKey; key?: string }[] = [
  { format: 'bold', label: <b>B</b>, tip: 'indDocBold', key: 'b' },
  { format: 'italic', label: <i>I</i>, tip: 'indDocItalic', key: 'i' },
  { format: 'heading', label: 'H', tip: 'indDocHeading' },
  { format: 'list', label: '•', tip: 'indDocList' },
  { format: 'code', label: <code>{'<>'}</code>, tip: 'indDocCode' }
]

interface Props {
  value: string
  onChange: (text: string) => void
  onSave: () => void // Ctrl+S
}

// Editor of a description: text with formatting buttons, and how it will look
function DocEditor({ value, onChange, onSave }: Props): React.JSX.Element {
  const ref = useRef<HTMLTextAreaElement>(null)

  // Typed by the browser rather than set as a new value: Ctrl+Z also undoes the buttons
  const apply = ({ from, to, insert, select }: DocEdit): void => {
    const el = ref.current
    if (!el || value.length - (to - from) + insert.length > MAX_DOC) return
    el.focus()
    el.setSelectionRange(from, to)
    document.execCommand(insert === '' ? 'delete' : 'insertText', false, insert)
    el.setSelectionRange(...select)
  }
  const format = (f: DocFormat): void => {
    const el = ref.current
    if (el) apply(formatEdit(value, el.selectionStart, el.selectionEnd, f))
  }
  const color = (name: string): void => {
    const el = ref.current
    if (!el) return
    const at = el.selectionStart
    const insert = `[${name}] `
    const after = at + insert.length
    apply({ from: at, to: at, insert, select: [after, after] })
  }

  return (
    <div className="sdoc-editor">
      <div className="sdoc-write">
        {/* the text keeps its selection while a button is pressed */}
        <div className="sdoc-tools" onMouseDown={(e) => e.preventDefault()}>
          {BUTTONS.map((b) => (
            <button
              key={b.format}
              className="ind-btn"
              title={t(b.tip)}
              onClick={() => format(b.format)}
            >
              {b.label}
            </button>
          ))}
          <span className="sdoc-colors">
            {Object.entries(DOC_COLORS).map(([name, value]) => (
              <button
                key={name}
                className="sdoc-dot"
                style={{ background: value }}
                title={t('indDocColor').replace('{name}', name)}
                aria-label={t('indDocColor').replace('{name}', name)}
                onClick={() => color(name)}
              />
            ))}
          </span>
        </div>
        <textarea
          ref={ref}
          value={value}
          maxLength={MAX_DOC}
          placeholder={t('indDocPlaceholder')}
          aria-label={t('indDoc')}
          onChange={(e) => onChange(e.target.value)}
          onKeyDown={(e) => {
            if (!(e.ctrlKey || e.metaKey) || e.altKey) return
            const key = e.key.toLowerCase()
            const button = BUTTONS.find((b) => b.key === key)
            if (!button && key !== 's') return
            e.preventDefault()
            if (button) format(button.format)
            else onSave()
          }}
        />
      </div>
      <div className="sdoc-preview" aria-label={t('indDocPreview')}>
        {value.trim() === '' ? (
          <div className="ind-empty">{t('indDocPreview')}</div>
        ) : (
          <DocText text={value} />
        )}
      </div>
    </div>
  )
}

export default DocEditor
