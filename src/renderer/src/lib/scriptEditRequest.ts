// The <> button of an indicator legend, or the description of its settings window: the Pine editor panel opens on
// that script
interface ScriptEditRequest {
  id: string
  doc: boolean // on its description rather than its code
}
let pending: ScriptEditRequest | null = null
const listeners = new Set<() => void>()

export function requestScriptEdit(id: string, doc = false): void {
  pending = { id, doc }
  listeners.forEach((l) => l())
}

// The waiting script, once: the panel that takes it clears it
export function takeScriptEdit(): ScriptEditRequest | null {
  const request = pending
  pending = null
  return request
}

export function onScriptEditRequest(listener: () => void): () => void {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}
