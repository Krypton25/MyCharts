import type { ScriptDef } from '../../../shared/indicators'
import { isPlainScript } from '../../../shared/scriptLanguage'
import type { EditorInit } from '../components/ScriptEditor'
import { isEditableNative, nativeScript } from './nativeSources'

// The code to open in the editor: a drawing computed by the app is given as one script
export const editableCode = (s: ScriptDef): Promise<string> =>
  s.native && isEditableNative(s.native)
    ? nativeScript(s.native, s.name, s.code)
    : Promise.resolve(s.code)

// The included code of a script edited in place (undefined: not edited)
export const originalCode = (s: ScriptDef | undefined): Promise<string | undefined> =>
  s?.editedNative && s.original !== undefined
    ? nativeScript(s.editedNative, s.name, s.original)
    : Promise.resolve(s?.original)

// A script opened in the editor: in place, or as a new personal copy
export const editInit = async (s: ScriptDef): Promise<EditorInit> => {
  const code = await editableCode(s)
  const doc = s.doc ?? ''
  return { id: s.id, name: s.name, code, doc, saved: { name: s.name, code, doc } }
}
export const copyInit = async (s: ScriptDef): Promise<EditorInit> => ({
  name: `${s.name} (copy)`,
  code: await editableCode(s),
  doc: s.doc ?? s.description, // the copy may change it: the one of an included script is fixed
  saved: { name: '', code: '', doc: '' }
})
export const newInit = (code: string): EditorInit => ({
  name: '',
  code,
  doc: '',
  saved: { name: '', code: '', doc: '' }
})

// What to keep when the text of the editor is saved over the script `s`. A drawing of the app whose text is back to
// the included one keeps its short code: the app computes it again. null: no longer a script that can draw it.
export async function codeToSave(s: ScriptDef | undefined, text: string): Promise<string | null> {
  const native = s?.native ?? s?.editedNative
  if (!s || !native) return text
  if (!isPlainScript(text)) return null
  const settings = s.original ?? s.code
  const included = await nativeScript(native, s.name, settings)
  return layoutFree(included) === layoutFree(text) ? settings : text
}

// Code compared without its layout (line ends, spaces, quote style): an edited script whose only
// difference is its layout counts as the included one, so later updates of that script reach it
export const layoutFree = (code: string): string =>
  code
    .replace(/\r/g, '')
    .replace(/"/g, "'")
    .replace(/[ \t]+/g, ' ')
    .replace(/ ?([=,]) ?/g, '$1')
    .replace(/ *\n[ \n]*/g, '\n')
    .trim()
