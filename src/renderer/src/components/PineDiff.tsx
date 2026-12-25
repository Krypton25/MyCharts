import { useEffect, useRef } from 'react'
import * as monaco from '../lib/monaco'
import { pineThemeName, registerPine } from '../lib/pineLanguage'
import { languageOf } from '../../../shared/scriptLanguage'

// Read-only comparison of an earlier version (left) with the code being edited (right)
function PineDiff({
  original,
  modified
}: {
  original: string
  modified: string
}): React.JSX.Element {
  const hostRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const host = hostRef.current
    if (!host) return
    registerPine()
    const diff = monaco.editor.createDiffEditor(host, {
      readOnly: true,
      originalEditable: false,
      automaticLayout: true,
      renderSideBySide: true,
      minimap: { enabled: false },
      fontSize: 13,
      fontFamily: "Consolas, 'Cascadia Mono', monospace",
      scrollBeyondLastLine: false,
      theme: pineThemeName()
    })
    const o = monaco.editor.createModel(original, languageOf(original))
    const m = monaco.editor.createModel(modified, languageOf(modified))
    diff.setModel({ original: o, modified: m })
    return () => {
      diff.dispose()
      o.dispose()
      m.dispose()
    }
  }, [original, modified])

  return <div className="pine-editor" ref={hostRef} />
}

export default PineDiff
