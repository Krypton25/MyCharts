// Copies a text. Browsers give navigator.clipboard to secure pages only: the web client over plain http has none (reading
// it threw), so the text goes through a hidden field and the old copy command there.
export async function copyText(text: string): Promise<void> {
  if (navigator.clipboard) return navigator.clipboard.writeText(text)
  const focused = document.activeElement
  const field = document.createElement('textarea')
  field.value = text
  field.readOnly = true // no keyboard on a phone
  field.style.cssText = 'position: fixed; top: 0; left: 0; opacity: 0; font-size: 16px'
  document.body.append(field)
  field.focus({ preventScroll: true })
  field.setSelectionRange(0, text.length)
  const copied = document.execCommand('copy')
  field.remove()
  if (focused instanceof HTMLElement) focused.focus({ preventScroll: true })
  if (!copied) throw new Error('Copy refused by the browser')
}
