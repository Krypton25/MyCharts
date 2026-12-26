// Short name of a script's code: a web client names the scripts the PC already has instead of sending them with every
// run. Only a name: the PC runs the code it holds under it, checked as any other (main/indicators/scriptTrust.ts).
export function codeKey(code: string): string {
  let a = 0x811c9dc5
  let b = 0x9e3779b9
  for (let i = 0; i < code.length; i++) {
    const c = code.charCodeAt(i)
    a = Math.imul(a ^ c, 0x01000193)
    b = Math.imul(b ^ c, 0x85ebca6b) ^ (b >>> 13)
  }
  return `${code.length}-${(a >>> 0).toString(36)}-${(b >>> 0).toString(36)}`
}
