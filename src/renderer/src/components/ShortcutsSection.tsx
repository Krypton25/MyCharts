import { useEffect, useState } from 'react'
import { SHORTCUT_GROUPS } from '../lib/actions'
import {
  canBind,
  comboOf,
  MODIFIER_KEYS,
  type HeldMods,
  commandOf,
  isChanged,
  keyOf,
  resetShortcuts,
  setShortcut,
  useShortcutsVersion
} from '../lib/keymap'
import { keysFor } from '../lib/platform'
import { KIND_LIST, KINDS } from '../lib/drawingKinds'
import { PANELS } from '../panels/registry'
import { t } from '../i18n'
import SettingHeader from './SettingHeader'
import type { DrawingKind } from '../../../shared/drawings'

// Settings > Shortcuts: the fixed keys, and the shortcuts the person changes (click the key, press the new one).
// Any drawing tool or panel can get a shortcut of its own ("Give a shortcut to…").

const LISTED = new Set(
  SHORTCUT_GROUPS.flatMap((g) => g.items.flatMap((i) => ('command' in i ? [i.command] : [])))
)

// Name of a command that is not in the groups (a tool or a panel given a shortcut by the person)
function commandName(id: string): string {
  if (id.startsWith('tool:')) {
    const k = KINDS[id.slice(5) as DrawingKind]
    return k ? t(k.label) : id
  }
  const p = PANELS.find((x) => `panel:${x.id}` === id)
  return p ? t(p.titleKey) : id
}

const TEXTS = new Map(
  SHORTCUT_GROUPS.flatMap((g) =>
    g.items.flatMap((i) => ('command' in i ? [[i.command, i.text] as const] : []))
  )
)
const nameOf = (id: string): string => TEXTS.get(id) ?? commandName(id)

function ShortcutsSection(): React.JSX.Element {
  useShortcutsVersion() // re-render when a shortcut changes
  const [recording, setRecording] = useState<string | null>(null)
  const [message, setMessage] = useState<string | null>(null)

  // Modifiers held while a key is being read, shown in the button ("Ctrl+Alt+…") so one can see what arrives
  const [held, setHeld] = useState<HeldMods>({ ctrl: false, alt: false, shift: false })

  // The next key press becomes the shortcut (Esc cancels); it reaches nothing else
  useEffect(() => {
    if (!recording) return
    const mods: HeldMods = { ctrl: false, alt: false, shift: false }
    setHeld({ ...mods })
    // the state of a modifier from its own key, for tools that send the key without the modifier flags
    const track = (e: KeyboardEvent, down: boolean): boolean => {
      const m =
        e.key === 'Control' ? 'ctrl' : e.key === 'Alt' ? 'alt' : e.key === 'Shift' ? 'shift' : null
      if (!m) return false
      mods[m] = down
      setHeld({ ...mods })
      return true
    }
    const onUp = (e: KeyboardEvent): void => {
      e.preventDefault()
      e.stopImmediatePropagation()
      track(e, false)
    }
    const onKey = (e: KeyboardEvent): void => {
      e.preventDefault()
      e.stopImmediatePropagation()
      if (e.key === 'Escape') return setRecording(null)
      if (track(e, true) || MODIFIER_KEYS.includes(e.key)) return // a modifier alone: wait for the key
      const combo = comboOf(e, mods)
      if (!combo) {
        setMessage(
          t('scUnknown').replace('{k}', `${e.key || '?'} / ${e.code || '?'} / ${e.keyCode}`)
        )
        return
      }
      if (!canBind(combo)) {
        setMessage(t('scReserved').replace('{k}', keysFor(combo)))
        return
      }
      const owner = commandOf(combo)
      setShortcut(recording, combo)
      setMessage(
        owner && owner !== recording
          ? t('scMoved').replace('{k}', keysFor(combo)).replace('{c}', nameOf(owner))
          : null
      )
      setRecording(null)
    }
    window.addEventListener('keydown', onKey, true)
    window.addEventListener('keyup', onUp, true)
    return () => {
      window.removeEventListener('keydown', onKey, true)
      window.removeEventListener('keyup', onUp, true)
    }
  }, [recording])

  const heldText = keysFor(
    `${held.ctrl ? 'Ctrl+' : ''}${held.alt ? 'Alt+' : ''}${held.shift ? 'Shift+' : ''}`
  )

  const keyButton = (id: string): React.JSX.Element => {
    const k = keyOf(id)
    return (
      <span className="sc-edit">
        <button
          className={
            'sc-key' + (recording === id ? ' rec' : '') + (isChanged(id) ? ' changed' : '')
          }
          title={t('scChangeTip')}
          onClick={() => {
            setMessage(null)
            setRecording(recording === id ? null : id)
          }}
        >
          {recording === id
            ? heldText
              ? `${heldText}…`
              : t('scPress')
            : k
              ? keysFor(k)
              : t('scNone')}
        </button>
        {k && (
          <button className="icon-btn" title={t('scClear')} onClick={() => setShortcut(id, '')}>
            ×
          </button>
        )}
        {isChanged(id) && (
          <button className="icon-btn" title={t('scDefault')} onClick={() => setShortcut(id, null)}>
            ↺
          </button>
        )}
      </span>
    )
  }

  // Tools and panels the person gave a shortcut to, and those that could get one
  const extra = [
    ...KIND_LIST.map((k) => `tool:${k.id}`),
    ...PANELS.filter((p) => !(p.desktopOnly && window.api.remote)).map((p) => `panel:${p.id}`)
  ].filter((id) => !LISTED.has(id))
  const added = extra.filter((id) => keyOf(id) || recording === id)

  return (
    <div className="setting">
      <SettingHeader title={t('setSecShortcuts')} info={[t('shortcutsHint'), t('scHint')]} />
      <div className="wl-toolbar">
        <button className="pill" onClick={resetShortcuts}>
          {t('scResetAll')}
        </button>
        <select
          className="tf-select sc-give"
          value=""
          onChange={(e) => {
            if (!e.target.value) return
            setMessage(null)
            setRecording(e.target.value)
          }}
        >
          <option value="">{t('scGive')}</option>
          {extra
            .filter((id) => !keyOf(id))
            .map((id) => (
              <option key={id} value={id}>
                {commandName(id)}
              </option>
            ))}
        </select>
      </div>
      {message && <div className="wl-hint small">{message}</div>}
      {SHORTCUT_GROUPS.map((g) => (
        <div key={g.title} className="shortcut-group">
          <div className="shortcut-group-title">{g.title}</div>
          <table className="qt shortcut-table">
            <tbody>
              {g.items.map((s) =>
                'command' in s ? (
                  <tr key={s.command}>
                    <td>{keyButton(s.command)}</td>
                    <td>{s.text}</td>
                  </tr>
                ) : (
                  <tr key={s.keys}>
                    <td>
                      <kbd>{keysFor(s.keys)}</kbd>
                    </td>
                    <td>{s.text}</td>
                  </tr>
                )
              )}
            </tbody>
          </table>
        </div>
      ))}
      {added.length > 0 && (
        <div className="shortcut-group">
          <div className="shortcut-group-title">{t('scAdded')}</div>
          <table className="qt shortcut-table">
            <tbody>
              {added.map((id) => (
                <tr key={id}>
                  <td>{keyButton(id)}</td>
                  <td>{commandName(id)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  )
}

export default ShortcutsSection
