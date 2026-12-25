// PineTS runs alert() calls but ignores alertcondition(). To get the signals of a script, each
//   alertcondition(cond, title = "T", message = "M")
// is rewritten as
//   if cond
//       alert("§§" + (T) + "§§" + (M), alert.freq_once_per_bar)
// or, in a JavaScript / TypeScript script, as if (cond) { alert(...) }, over as many lines as the call it replaces.
// The text before/after "§§" lets the app tell the two kinds of events apart.

import { callArgs, callsOf } from '../../shared/scriptCalls'
import { runsAsCode } from '../../shared/scriptLanguage'

export const AC_MARK = '§§'

export function rewriteAlertConditions(code: string): string {
  const oneLine = (s: string): string => s.replace(/\s*\n\s*/g, ' ').trim()
  let out = ''
  let last = 0
  for (const { at, open, close, args } of callsOf(code, /^[ \t]*alertcondition[ \t]*\(/gm)) {
    const { named, positional } = callArgs(args)
    const [cond, title, message] = [
      named.condition ?? positional[0] ?? '',
      named.title ?? positional[1] ?? '""',
      named.message ?? positional[2] ?? '""'
    ].map(oneLine)
    if (!cond) continue
    const indent = code.slice(at, open).replace(/\S[\s\S]*$/, '')
    const lines = code.slice(at, close).split('\n').length - 1
    const replacement = runsAsCode(code)
      ? `${indent}if (${cond}) { alert("${AC_MARK}" + (${title}) + "${AC_MARK}" + (${message}), alert.freq_once_per_bar) }${'\n'.repeat(lines)}`
      : `${indent}if ${cond}\n` +
        `${indent}    alert("${AC_MARK}" + str.tostring(${title}) + "${AC_MARK}" + str.tostring(${message}), alert.freq_once_per_bar)`
    out += code.slice(last, at) + replacement
    last = close + 1
  }
  return out + code.slice(last)
}

// "§§Title§§Message" -> title and message (a plain alert() has no title)
export function parseAlertMessage(raw: string): { title: string; message: string } {
  if (raw.startsWith(AC_MARK)) {
    const rest = raw.slice(AC_MARK.length)
    const i = rest.indexOf(AC_MARK)
    if (i >= 0) return { title: rest.slice(0, i), message: rest.slice(i + AC_MARK.length) }
  }
  return { title: '', message: raw }
}
