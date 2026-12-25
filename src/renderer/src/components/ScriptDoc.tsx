import { t } from '../i18n'
import { parseDoc, type DocInline } from '../lib/scriptDoc'
import { onChart } from '../lib/readableColor' // as drawn on this theme: white dots are black on a pale one
import type { ScriptDef } from '../../../shared/indicators'

const Inline = ({ content }: { content: DocInline[] }): React.JSX.Element => (
  <>
    {content.map((c, i) => {
      switch (c.kind) {
        case 'color':
          return (
            <span
              key={i}
              className="sdoc-dot"
              style={{ background: onChart(c.color) }}
              title={c.name}
            />
          )
        case 'bold':
          return <b key={i}>{c.text}</b>
        case 'italic':
          return <i key={i}>{c.text}</i>
        case 'code':
          return <code key={i}>{c.text}</code>
        default:
          return <span key={i}>{c.text}</span>
      }
    })}
  </>
)

// A formatted description (marks: lib/scriptDoc.ts)
export function DocText({ text }: { text: string }): React.JSX.Element {
  return (
    <div className="sdoc">
      {parseDoc(text).map((b, i) =>
        b.kind === 'list' ? (
          <ul key={i}>
            {b.items.map((item, k) => (
              <li key={k}>
                <Inline content={item} />
              </li>
            ))}
          </ul>
        ) : b.kind === 'heading' ? (
          <h4 key={i}>
            <Inline content={b.content} />
          </h4>
        ) : (
          <p key={i}>
            <Inline content={b.content} />
          </p>
        )
      )}
    </div>
  )
}

interface Props {
  script: ScriptDef
  onEdit?: () => void // personal script: opens its description in the editor
}

// Description of a script, read-only: the detailed one, else the line of the library
function ScriptDoc({ script, onEdit }: Props): React.JSX.Element {
  const text = script.doc || script.description
  return (
    <>
      {text ? <DocText text={text} /> : <div className="ind-empty">{t('indDocNone')}</div>}
      {script.builtin && script.doc && <div className="ind-hint">{t('indDocColors')}</div>}
      {script.builtin
        ? script.original !== undefined && <div className="ind-hint">{t('indDocModified')}</div>
        : onEdit && (
            <button className="ind-btn sdoc-edit" onClick={onEdit}>
              {t(script.doc ? 'indDocEdit' : 'indDocAdd')}
            </button>
          )}
    </>
  )
}

export default ScriptDoc
