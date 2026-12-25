import { useEffect, useState } from 'react'
import { t, type TextKey } from '../i18n'
import { formatEntryTime } from '../lib/format'
import { confirmResetScript } from '../lib/resetScript'
import type { ScriptVersion } from '../../../shared/indicators'
import { isPlainScript, languageOf, type ScriptLanguage } from '../../../shared/scriptLanguage'
import type { IndicatorsApi } from '../lib/useIndicatorManager'
import { PineDiff, PineEditor } from './LazyPine'
import DocEditor from './DocEditor'
import ScriptDoc from './ScriptDoc'
import { askScriptReview } from './ScriptReview'
import { idForName } from '../lib/scriptNameClash'
import { codeToSave, originalCode } from '../lib/scriptEdit'

export interface EditorInit {
  id?: string // missing = new script (or copy of an included one)
  name: string
  code: string
  doc: string // description (lib/scriptDoc.ts); fixed for an included script
  showDoc?: boolean // opens on the description
  saved: { name: string; code: string; doc: string } // what is saved already: to tell whether there are unsaved changes
}

const LANGUAGE_TEXT: Record<ScriptLanguage, TextKey> = {
  pine: 'indLangPine',
  javascript: 'indLangJs',
  typescript: 'indLangTs'
}

interface Props {
  indicators: IndicatorsApi
  init: EditorInit
  compact?: boolean // narrow layout (side pane): the history goes under the code
  backLabel: string
  onBack: () => void
  onDirty: (dirty: boolean) => void // there are unsaved changes (lib/unsaved.ts)
}

// Editor of a personal Pine script: code (Monaco), name, save, history of the versions, result of the last run.
// Used by the indicator manager and by the Pine editor panel of the side pane.
function ScriptEditor({
  indicators,
  init,
  compact,
  backLabel,
  onBack,
  onDirty
}: Props): React.JSX.Element {
  const { active, byId, status } = indicators
  const [editing, setEditing] = useState<{ id?: string; name: string; code: string; doc: string }>({
    id: init.id,
    name: init.name,
    code: init.code,
    doc: init.doc
  })
  const [showDoc, setShowDoc] = useState(init.showDoc ?? false)
  const [baseline, setBaseline] = useState(init.saved)
  const [error, setError] = useState<string | null>(null)
  const [confirmDelete, setConfirmDelete] = useState(false)
  const [showHistory, setShowHistory] = useState(false)
  const [diffOf, setDiffOf] = useState<number | null>(null) // index of the version compared with the code

  const included = editing.id?.startsWith('builtin:') ?? false

  const save = async (alsoAdd: boolean): Promise<void> => {
    if (editing.name.trim() === '') return setError(t('indNeedName'))
    if (editing.code.trim() === '') return setError(t('indNeedCode'))
    // a new script under a name already used: replace that script, or cancel
    const sameId = editing.id ? editing.id : await idForName(indicators.scripts, editing.name)
    if (sameId === null) return
    const code = await codeToSave(
      included && editing.id ? byId.get(editing.id) : undefined,
      editing.code
    )
    if (code === null) return setError(t('indNeedPlain'))
    const id = indicators.saveScript({
      name: editing.name,
      code,
      ...(editing.doc !== baseline.doc ? { doc: editing.doc } : {}),
      ...(sameId ? { id: sameId } : {})
    })
    if (alsoAdd) indicators.addIndicator(id)
    setError(null)
    setEditing({ ...editing, id }) // stays in the editor (the history starts working after the first save)
    setBaseline({ name: editing.name, code: editing.code, doc: editing.doc })
  }

  const original = included && editing.id ? byId.get(editing.id)?.original : undefined

  const remove = (): void => {
    const id = editing.id
    if (!id) return
    if (!included) {
      if (!confirmDelete) {
        setConfirmDelete(true)
        return
      }
      setConfirmDelete(false)
      indicators.deleteScript(id)
      onDirty(false)
      onBack()
      return
    }
    // Reset: back to the original code of the included script, after a warning (nothing is kept)
    void confirmResetScript().then(async (ok) => {
      if (!ok) return
      const code = await originalCode(byId.get(id))
      indicators.resetScript(id)
      if (code !== undefined) {
        setEditing({ ...editing, code })
        setBaseline({ name: editing.name, code, doc: editing.doc })
      }
    })
  }

  const restore = (v: ScriptVersion): void => {
    setEditing({ ...editing, name: v.name || editing.name, code: v.code })
    setDiffOf(null)
    setShowDoc(false)
  }

  const plain = isPlainScript(editing.code)
  const dirty =
    editing.name !== baseline.name || editing.code !== baseline.code || editing.doc !== baseline.doc
  useEffect(() => {
    onDirty(dirty)
    return () => onDirty(false)
  }, [dirty, onDirty])
  const versions = (editing.id ? byId.get(editing.id)?.versions : undefined) ?? []
  const diffVersion = diffOf !== null && !showDoc ? versions[diffOf] : undefined
  const includedDef = included && editing.id ? byId.get(editing.id) : undefined
  // Result of the last run of this script on the chart (errors and warnings of its indicators)
  const runStatuses = editing.id
    ? active.filter((a) => a.scriptId === editing.id).map((a) => status[a.uid])
    : []
  const runStatus =
    runStatuses.find((st) => st?.error) ?? runStatuses.find((st) => st && st.warnings.length > 0)

  return (
    <div className={'ind-editor' + (compact ? ' compact' : '')}>
      <div className="ind-editor-top">
        <input
          className="ind-name"
          placeholder={t('indName')}
          value={editing.name}
          readOnly={included}
          title={included ? t('indBuiltinName') : undefined}
          maxLength={60}
          onChange={(e) => setEditing({ ...editing, name: e.target.value })}
        />
        {/* the first line tells the language: //@PineTS JavaScript, //@TypeScript TypeScript, else Pine */}
        <span
          className={'ind-lang ' + languageOf(editing.code)}
          title={t(plain ? 'indPlainHint' : 'indLangTip')}
        >
          {plain ? 'TypeScript' : t(LANGUAGE_TEXT[languageOf(editing.code)])}
        </span>
        <button
          className={'ind-btn' + (showDoc ? ' primary' : '')}
          title={t(included ? 'indDocFixedTip' : 'indDocTip')}
          onClick={() => setShowDoc(!showDoc)}
        >
          {t('indDoc')}
        </button>
        {!included && (
          <button
            className="ind-btn"
            title={t('srCheckTip')}
            onClick={() =>
              void askScriptReview({
                name: editing.name,
                code: editing.code,
                intro: t('srCheckIntro')
              })
            }
          >
            {t('srCheck')}
          </button>
        )}
        {diffVersion && (
          <button className="ind-btn" onClick={() => setDiffOf(null)}>
            {t('indBackToEditor')}
          </button>
        )}
        {editing.id && (
          <button
            className={'ind-btn' + (showHistory ? ' primary' : '')}
            onClick={() => setShowHistory(!showHistory)}
          >
            {t('indHistory')}
            {versions.length > 0 ? ` (${versions.length})` : ''}
          </button>
        )}
      </div>
      <div className="ind-editor-main">
        <div className="ind-editor-pane">
          {showDoc ? (
            includedDef ? (
              <div className="sdoc-page">
                <ScriptDoc script={includedDef} />
                <div className="ind-hint">{t('indDocFixedTip')}</div>
              </div>
            ) : (
              <DocEditor
                value={editing.doc}
                onChange={(doc) => setEditing((cur) => ({ ...cur, doc }))}
                onSave={() => void save(false)}
              />
            )
          ) : diffVersion ? (
            <>
              <div className="ind-hint">{t('indComparing')}</div>
              <PineDiff original={diffVersion.code} modified={editing.code} />
            </>
          ) : (
            <PineEditor
              value={editing.code}
              onChange={(code) => setEditing((cur) => ({ ...cur, code }))}
              onSave={() => void save(false)}
            />
          )}
        </div>
        {showHistory && editing.id && (
          <div className="ind-history">
            {versions.length === 0 && <div className="tree-empty">{t('indNoVersions')}</div>}
            {versions.map((v, i) => (
              <div className={'ind-version' + (diffOf === i ? ' on' : '')} key={i}>
                <div className="ind-version-date">
                  {v.savedAt > 0 ? formatEntryTime(v.savedAt) : '—'}
                </div>
                <div className="ind-version-meta">
                  {v.name} · {v.code.split('\n').length} lines
                </div>
                <div className="ind-version-actions">
                  <button
                    className="ind-btn"
                    onClick={() => {
                      setDiffOf(diffOf === i && !showDoc ? null : i)
                      setShowDoc(false)
                    }}
                  >
                    {t('indCompare')}
                  </button>
                  <button className="ind-btn" onClick={() => restore(v)}>
                    {t('indRestore')}
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
      <div className="ind-hint">
        {!showDoc && t(plain ? 'indPlainHint' : 'indCodeHint')}
        {showDoc && !included && t('indDocHint')}
        {dirty && <span className="ind-unsaved"> • {t('indUnsaved')}</span>}
      </div>
      <div className="ind-console" aria-label={t('indConsole')}>
        <div className="ind-console-title">{t('indConsole')}</div>
        {error && <div className="ind-error">{error}</div>}
        {runStatus?.error && (
          <div className="ind-error">
            {t('indLastRun')}: {runStatus.error}
          </div>
        )}
        {runStatus?.warnings.map((w, i) => (
          <div className="ind-warn" key={i}>
            {w}
          </div>
        ))}
        {!error && !runStatus && (
          <div className="ind-console-idle">
            {runStatuses.length > 0 ? t('indConsoleOk') : t('indConsoleIdle')}
          </div>
        )}
      </div>
      <div className="ind-editor-actions">
        <button className="ind-btn primary" onClick={() => void save(false)}>
          {t('indSave')}
        </button>
        <button className="ind-btn" onClick={() => void save(true)}>
          {t('indSaveAdd')}
        </button>
        {editing.id && (!included || original !== undefined) && (
          <button
            className="ind-btn danger"
            title={included ? t('indResetTip') : undefined}
            onClick={remove}
          >
            {included ? t('indResetCode') : confirmDelete ? t('indDeleteConfirm') : t('indDelete')}
          </button>
        )}
        <button className="ind-btn" onClick={onBack}>
          {backLabel}
        </button>
      </div>
    </div>
  )
}

export default ScriptEditor
