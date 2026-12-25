import { useEffect, useRef } from 'react'
import * as monaco from '../lib/monaco'
import { pineThemeName, registerPine } from '../lib/pineLanguage'
import { languageOf } from '../../../shared/scriptLanguage'

const FONT = "Consolas, 'Cascadia Mono', monospace"

interface Props {
  value: string
  onChange: (code: string) => void
  onSave: () => void // Ctrl+S
  readOnly?: boolean // shown, not edited (the code of an app drawing)
  language?: string // instead of the language read from the code (shared/scriptLanguage.ts)
}

// Code editor for Pine scripts (Monaco): highlighting, completion (Ctrl+Space or after "ta."), Ctrl+S.
// A script that starts with //@PineTS is JavaScript, with //@TypeScript TypeScript: highlighted as such.
function PineEditor({ value, onChange, onSave, readOnly, language }: Props): React.JSX.Element {
  const hostRef = useRef<HTMLDivElement>(null)
  const editorRef = useRef<monaco.editor.IStandaloneCodeEditor | null>(null)
  const initialRef = useRef(value)
  const onChangeRef = useRef(onChange)
  const onSaveRef = useRef(onSave)
  const fixedRef = useRef({ readOnly: readOnly ?? false, language })

  useEffect(() => {
    onChangeRef.current = onChange
    onSaveRef.current = onSave
  })

  useEffect(() => {
    const host = hostRef.current
    if (!host) return
    registerPine()
    // Suggestions and hovers go to a layer of the page body: inside the draggable Indicators window (a
    // transform) or a zoomed pane, Monaco's fixed widgets were placed away from the cursor
    const overflow = document.createElement('div')
    overflow.className = 'monaco-editor pine-overflow'
    document.body.appendChild(overflow)
    const editor = monaco.editor.create(host, {
      value: initialRef.current,
      language: fixedRef.current.language ?? languageOf(initialRef.current),
      readOnly: fixedRef.current.readOnly,
      theme: pineThemeName(),
      automaticLayout: true,
      minimap: { enabled: false },
      fontSize: 13,
      fontFamily: FONT,
      tabSize: 2,
      insertSpaces: true,
      scrollBeyondLastLine: false,
      fixedOverflowWidgets: true, // suggestions are not clipped by the dialog
      overflowWidgetsDomNode: overflow,
      renderWhitespace: 'none'
    })
    editorRef.current = editor
    const sub = editor.onDidChangeModelContent(() => {
      const code = editor.getValue()
      const model = editor.getModel()
      const lang = fixedRef.current.language ?? languageOf(code)
      if (model && model.getLanguageId() !== lang) monaco.editor.setModelLanguage(model, lang)
      onChangeRef.current(code)
    })
    // an action belongs to its editor (a command would answer for every editor of the window)
    const saveKey = editor.addAction({
      id: 'save',
      label: 'Save',
      keybindings: [monaco.KeyMod.CtrlCmd | monaco.KeyCode.KeyS],
      run: () => onSaveRef.current()
    })
    // Monaco lines the suggestion list up with the start of the word: it is moved under the blinking cursor
    const root = editor.getDomNode()
    const placeSuggest = (): void => {
      const w = overflow.querySelector<HTMLElement>('.suggest-widget.visible')
      const pos = editor.getPosition()
      const caret = pos ? editor.getScrolledVisiblePosition(pos) : null
      if (!w || !root || !caret) return
      w.style.translate = ''
      const rect = w.getBoundingClientRect()
      const caretX = root.getBoundingClientRect().left + caret.left
      const dx = Math.min(caretX - rect.left, window.innerWidth - rect.right - 4)
      w.style.translate = Math.abs(dx) < 1 ? '' : `${Math.round(dx)}px 0`
    }
    let busy = false
    const observer = new MutationObserver(() => {
      if (busy) return
      busy = true
      requestAnimationFrame(() => {
        placeSuggest()
        requestAnimationFrame(() => {
          busy = false
        })
      })
    })
    observer.observe(overflow, {
      subtree: true,
      attributes: true,
      attributeFilter: ['class', 'style']
    })
    editor.focus()
    return () => {
      observer.disconnect()
      sub.dispose()
      saveKey.dispose()
      overflow.remove()
      const model = editor.getModel()
      editor.dispose()
      model?.dispose()
      editorRef.current = null
    }
  }, [])

  // The code was changed from outside (restoring a version): keep the undo history
  useEffect(() => {
    const editor = editorRef.current
    const model = editor?.getModel()
    if (!editor || !model || editor.getValue() === value) return
    if (fixedRef.current.readOnly) return model.setValue(value) // (edits are refused in a read-only editor)
    editor.executeEdits('external', [{ range: model.getFullModelRange(), text: value }])
    editor.pushUndoStop()
  }, [value])

  return <div className="pine-editor" ref={hostRef} />
}

export default PineEditor
