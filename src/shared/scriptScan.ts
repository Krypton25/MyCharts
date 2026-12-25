// Light scan of a script someone else wrote (an agent's proposal, code found on the web): the constructs an indicator
// has no use for, with their lines. A tripwire, not a wall: code can be written to escape it, so an empty result means
// « nothing suspicious found », never « safe ». What really holds a script is the isolated process (main/indicators).

export type SuspectKind =
  'system' | 'modules' | 'network' | 'codeFromText' | 'innards' | 'hidden' | 'storage'

export interface Suspect {
  kind: SuspectKind
  word: string // what was found
  line: number // 1-based
}

const RULES: { kind: SuspectKind; re: RegExp }[] = [
  { kind: 'system', re: /\b(?:process|child_process|Deno|Bun|Buffer|__dirname|__filename)\b/g },
  { kind: 'modules', re: /\brequire\b|\bimport\s*\(|\bgetBuiltinModule\b|\bmodule\.exports\b/g },
  {
    kind: 'network',
    re: /\b(?:fetch|XMLHttpRequest|WebSocket|EventSource|sendBeacon)\b|\b(?:https?|wss?|ftp):\/\/[^\s'"`]+/g
  },
  {
    kind: 'codeFromText',
    re: /\beval\b|\bFunction\b|\bWebAssembly\b|\bset(?:Timeout|Interval)\s*\(\s*['"`]/g
  },
  {
    kind: 'innards',
    re: /\bconstructor\b|\b__proto__\b|\bprototype\b|\b(?:globalThis|global|window|self)\b(?=\s*[.[])|\bglobalThis\b|\bReflect\b|\bProxy\b|\bprepareStackTrace\b/g
  },
  {
    kind: 'hidden',
    re: /\\u\{?[0-9a-fA-F]{2,6}\}?|\\x[0-9a-fA-F]{2}|\b(?:atob|btoa|unescape|fromCharCode|fromCodePoint)\b|[A-Za-z0-9+/=]{120,}|[\u200b-\u200f\u202a-\u202e\u2060-\u2069]/g
  },
  { kind: 'storage', re: /\b(?:localStorage|sessionStorage|indexedDB|document\.cookie)\b/g }
]

const MAX_SUSPECTS = 60
const MAX_WORD = 40

// Lines that are only a // comment are skipped; everything else is read as it is, texts and block comments included:
// telling them apart exactly is what a hidden piece of code would play with
export function scanScript(code: string): Suspect[] {
  const seen = new Set<string>()
  return code
    .split('\n')
    .flatMap((text, i) =>
      /^\s*\/\/(?!.*[\u2028\u2029])/.test(text)
        ? []
        : RULES.flatMap(({ kind, re }) =>
            [...text.matchAll(re)].map((m) => ({
              kind,
              word: m[0].slice(0, MAX_WORD),
              line: i + 1
            }))
          )
    )
    .filter((s) => {
      const key = `${s.kind}|${s.word}|${s.line}`
      return !seen.has(key) && seen.add(key) !== undefined
    })
    .slice(0, MAX_SUSPECTS)
}
