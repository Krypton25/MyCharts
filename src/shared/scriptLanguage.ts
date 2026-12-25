// Indicator scripts come in three languages, all run by PineTS: Pine Script (v5/v6), JavaScript in the PineTS syntax
// (same functions: ta.*, plot, input.*, label.new..., written as JavaScript). A JavaScript script starts with the
// line //@PineTS; anything else is Pine. A TypeScript script starts with the line //@TypeScript: the same as a
// JavaScript one, with types, erased just before it runs (main/indicators/scriptHost.ts).

export type ScriptLanguage = 'pine' | 'javascript' | 'typescript'

export const languageOf = (code: string): ScriptLanguage =>
  /^\s*\/\/\s*@typescript\b/i.test(code)
    ? 'typescript'
    : /^\s*\/\/\s*@pinets\b/i.test(code)
      ? 'javascript'
      : 'pine'

// A plain TypeScript / JavaScript script (second line //@plain) does not go through the engine: it has no Pine function,
// its `main(candles, inputs, chart)` gets the bars and gives back what to draw (main/indicators/plainScript.ts). The
// editable copies of the app's own drawings are written this way. Never one with a //@version line: such a source is
// taken for Pine where a script is judged (main/indicators/scriptHolds.ts).
export const isPlainScript = (code: string): boolean =>
  languageOf(code) !== 'pine' &&
  runsAsCode(code) &&
  /^[^\n]*\n\s*\/\/\s*@plain\b/.test(code.trimStart())

// Settings of a plain script: declared in Pine's words in the text SETTINGS (the rest of the source is not searched)
export const settingsText = (code: string): string =>
  isPlainScript(code) ? (/\bSETTINGS\s*=\s*`([^`]*)`/.exec(code)?.[1] ?? '') : code

// The engine reads a source without the //@version=N line as a program (JavaScript), whatever the app calls it
export const runsAsCode = (code: string): boolean =>
  !/^\s*\/\/\s*@version\s*=\s*(\d+)\s*$/im.test(code)
