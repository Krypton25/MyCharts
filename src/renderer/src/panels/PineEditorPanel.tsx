import { useEffect, useState } from 'react'
import { t } from '../i18n'
import ScriptEditor, { type EditorInit } from '../components/ScriptEditor'
import { useIndicatorsApi } from '../lib/indicatorsStore'
import { onScriptEditRequest, takeScriptEdit } from '../lib/scriptEditRequest'
import { editInit, newInit } from '../lib/scriptEdit'
import { useUnsaved } from '../lib/unsaved'
import { NEW_SCRIPT_KINDS } from '../lib/scriptTemplates'

// Side pane: write and edit your own Pine scripts (same editor as in the indicator manager)
function PineEditorPanel(): React.JSX.Element {
  const indicators = useIndicatorsApi()
  const [init, setInit] = useState<{ key: number; value: EditorInit } | null>(null)
  const scripts = indicators?.scripts
  const { onDirty, leave } = useUnsaved()

  // The <> of an indicator legend: the script opens in place (an included one keeps its original: Reset)
  useEffect(() => {
    if (!scripts) return
    const take = (): void => {
      const request = takeScriptEdit()
      const s = request ? scripts.find((x) => x.id === request.id) : undefined
      if (!s) return
      leave(
        () =>
          void editInit(s).then((value) =>
            setInit({ key: Date.now(), value: { ...value, showDoc: request?.doc } })
          )
      )
    }
    take()
    return onScriptEditRequest(take)
  }, [scripts, leave])

  if (!indicators) return <div className="pane-empty">{t('panelComingSoon')}</div>

  const personal = indicators.scripts.filter((s) => !s.builtin)
  const open = (value: EditorInit): void => setInit({ key: Date.now(), value })

  if (init) {
    return (
      <ScriptEditor
        key={init.key}
        indicators={indicators}
        init={init.value}
        compact
        backLabel={t('indBack')}
        onBack={() => leave(() => setInit(null))}
        onDirty={onDirty}
      />
    )
  }

  return (
    <div className="pine-panel">
      {NEW_SCRIPT_KINDS.map((k, i) => (
        <button
          key={k.id}
          className={i === 0 ? 'ind-btn primary' : 'ind-btn'}
          title={t(k.tip)}
          onClick={() => open(newInit(k.code))}
        >
          + {t(k.label)}
        </button>
      ))}
      <div className="pine-panel-title">{t('indTabMine')}</div>
      {personal.length === 0 && <div className="pane-empty">{t('pineNoScripts')}</div>}
      {personal.map((s) => (
        <button key={s.id} className="pine-panel-item" onClick={() => void editInit(s).then(open)}>
          <span>{s.name}</span>
          <span className="pine-panel-meta">
            {indicators.active.filter((a) => a.scriptId === s.id).length > 0 ? '●' : ''}
          </span>
        </button>
      ))}
      {indicators.scripts.some((s) => s.original !== undefined) && (
        <div className="pine-panel-title">{t('pineModifiedIncluded')}</div>
      )}
      {indicators.scripts
        .filter((s) => s.original !== undefined)
        .map((s) => (
          <button
            key={s.id}
            className="pine-panel-item"
            onClick={() => void editInit(s).then(open)}
          >
            <span>{s.name}</span>
            <span className="pine-panel-meta">✎</span>
          </button>
        ))}
      <div className="ind-hint">{t('pineOpenManager')}</div>
    </div>
  )
}

export default PineEditorPanel
