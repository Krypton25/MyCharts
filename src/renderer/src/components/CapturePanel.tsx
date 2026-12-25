import { useEffect, useState } from 'react'
import { t, type TextKey } from '../i18n'
import {
  CAPTURE_DEFAULTS,
  captureChart,
  captureFileName,
  sanitizeCapture,
  toPng,
  type CaptureOptions
} from '../lib/chartCapture'
import { usePref } from '../lib/usePref'

const ROWS: { key: keyof CaptureOptions; label: TextKey }[] = [
  { key: 'legend', label: 'capLegend' },
  { key: 'panes', label: 'capPanes' },
  { key: 'indicators', label: 'capIndicators' }
]
const DONE_MS = 3000
// Copying a picture needs a secure page: missing in the web client opened over plain http
const canCopy = typeof ClipboardItem !== 'undefined' && navigator.clipboard?.write !== undefined

// ⋯ menu of the top bar: an image of the active chart with its axes, copied or saved
function CapturePanel({ ref }: { ref: React.Ref<HTMLDivElement> }): React.JSX.Element {
  const [raw, setRaw] = usePref<unknown>('captureOptions', CAPTURE_DEFAULTS)
  const options = sanitizeCapture(raw)
  const [note, setNote] = useState<{ text: TextKey; error: boolean } | null>(null)
  useEffect(() => {
    if (note === null) return
    const timer = window.setTimeout(() => setNote(null), DONE_MS)
    return () => window.clearTimeout(timer)
  }, [note])

  const copy = async (): Promise<void> => {
    try {
      let missing = false
      // the picture is handed over as a promise: some browsers only accept a copy started by the click itself
      const png = captureChart(options).then((image) => {
        missing = image === null
        if (!image) throw new Error('no chart')
        return toPng(image.canvas)
      })
      try {
        await navigator.clipboard.write([new ClipboardItem({ 'image/png': png })])
      } catch (e) {
        if (missing) return setNote({ text: 'capNoChart', error: true })
        throw e
      }
      setNote({ text: 'capCopied', error: false })
    } catch {
      setNote({ text: 'capFailed', error: true })
    }
  }

  const save = async (): Promise<void> => {
    setNote(null) // the save window says the rest
    try {
      const image = await captureChart(options)
      if (!image) return setNote({ text: 'capNoChart', error: true })
      const url = URL.createObjectURL(await toPng(image.canvas))
      const link = document.createElement('a')
      link.href = url
      link.download = captureFileName(image.name)
      link.click()
      window.setTimeout(() => URL.revokeObjectURL(url), 60_000)
    } catch {
      setNote({ text: 'capFailed', error: true })
    }
  }

  return (
    <div className="ct-pop capture-pop" ref={ref}>
      <div className="ct-group">{t('capTitle')}</div>
      {ROWS.map((r) => (
        <label key={r.key} className="lm-check">
          <input
            type="checkbox"
            checked={options[r.key]}
            onChange={(e) => setRaw({ ...options, [r.key]: e.target.checked })}
          />
          <span>{t(r.label)}</span>
        </label>
      ))}
      <div className="capture-actions">
        <button
          className="lm-btn"
          disabled={!canCopy}
          title={canCopy ? undefined : t('capCopyOff')}
          onClick={() => void copy()}
        >
          {t('capCopy')}
        </button>
        <button className="lm-btn" onClick={() => void save()}>
          {t('capSave')}
        </button>
      </div>
      {note && (
        <div className={note.error ? 'lm-error capture-note' : 'srv-done capture-note'}>
          {note.error ? '' : '✓ '}
          {t(note.text)}
        </div>
      )}
    </div>
  )
}

export default CapturePanel
