import { useEffect, useState } from 'react'
import { t } from '../i18n'
import type { ScriptDef } from '../../../shared/indicators'
import { nativeSources, type SourceFile } from '../lib/nativeSources'
import { PineEditor } from './LazyPine'

interface Props {
  name: string
  native: NonNullable<ScriptDef['native']>
  backLabel: string
  onBack: () => void
}

// The TypeScript code of a drawing computed by the app, read-only: one tab per file
function NativeCode({ name, native, backLabel, onBack }: Props): React.JSX.Element {
  const [files, setFiles] = useState<SourceFile[] | null>(null)
  const [shown, setShown] = useState(0)

  useEffect(() => {
    let live = true
    void nativeSources(native).then((f) => live && setFiles(f))
    return () => {
      live = false
    }
  }, [native])

  const file = files?.[shown]
  return (
    <div className="ind-editor">
      <div className="ind-editor-top">
        <input className="ind-name" value={name} readOnly />
        <span className="ind-lang typescript" title={t('indNativeTip')}>
          TypeScript
        </span>
      </div>
      <div className="ind-code-files">
        {(files ?? []).map((f, i) => (
          <button
            key={f.name}
            className={'ind-btn' + (i === shown ? ' primary' : '')}
            onClick={() => setShown(i)}
          >
            {f.name.split('/').pop()}
          </button>
        ))}
      </div>
      <div className="ind-editor-main">
        <div className="ind-editor-pane">
          {file ? (
            <PineEditor
              key={file.name}
              value={file.code}
              onChange={() => undefined}
              onSave={() => undefined}
              readOnly
              language="typescript"
            />
          ) : (
            <div className="pane-empty">{t('loading')}</div>
          )}
        </div>
      </div>
      <div className="ind-hint">
        {t('indNativeHint')}
        {file ? ` (${file.name})` : ''}
      </div>
      <div className="ind-editor-actions">
        <button className="ind-btn" onClick={onBack}>
          {backLabel}
        </button>
      </div>
    </div>
  )
}

export default NativeCode
