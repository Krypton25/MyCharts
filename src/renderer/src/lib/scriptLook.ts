import { markerLabels, oneLineText } from '../../../shared/screener'
import { pineTimeframeOf } from '../../../shared/alerts'
import type { InputValue, ScriptDef } from '../../../shared/indicators'
import { useEffect, useRef, useState } from 'react'

// Lines and background colours of a script, found by running it once on the chart's daily candles (kept for the
// session, by code)
export interface ScriptLook {
  plots: string[]
  colors: string[] // css colours of its backgrounds
  labelTexts: string[]
  labelStyles: string[]
  labelColors: string[]
  shapeTitles: string[] // plotshape() / plotchar()
  shapeKinds: string[]
  shapeColors: string[]
}
export const uniq = (list: (string | null)[]): string[] => [
  ...new Set(list.filter((v): v is string => typeof v === 'string' && v !== ''))
]
const plotCache = new Map<string, Promise<ScriptLook | string>>()
export function loadPlots(
  code: string,
  inputs: Record<string, InputValue> | undefined,
  providerId: string,
  symbol: string
): Promise<ScriptLook | string> {
  const key = `${code}\u0000${JSON.stringify(inputs ?? {})}`
  const known = plotCache.get(key)
  if (known) return known
  const run = (async (): Promise<ScriptLook | string> => {
    const candles = await window.api.getCandles({ providerId, symbol, timeframe: '1d' })
    if (!candles.ok) return candles.error
    const res = await window.api.runIndicator({
      code,
      inputs,
      candles: candles.candles.slice(-800),
      timeframe: pineTimeframeOf('1d')
    })
    if (!res.ok) return res.error
    const labels = [...res.labels, ...markerLabels(res.shapes)]
    return {
      plots: res.plots.filter((p) => p.style !== 'level').map((p) => p.title),
      colors: uniq(res.backgrounds.flatMap((b) => b.points.map((p) => p.color))),
      labelTexts: uniq(labels.map((l) => oneLineText(l.text)).filter(Boolean)).slice(0, 40),
      labelStyles: uniq(labels.map((l) => l.style)),
      labelColors: uniq(labels.map((l) => l.color)),
      shapeTitles: uniq(res.shapes.map((x) => x.title)),
      shapeKinds: uniq(res.shapes.map((x) => x.shape)),
      shapeColors: uniq(res.shapes.flatMap((x) => x.points.map((p) => p.color)))
    }
  })()
  plotCache.set(key, run)
  void run.then((r) => {
    if (typeof r === 'string') plotCache.delete(key) // an error is tried again next time
  })
  return run
}

// The same for the script a filter or a condition names. null: loading, a text: why it could not be read. `onLook` is the
// one of the last render: the answer may come after other changes.
export function useScriptLook(
  script: ScriptDef | undefined,
  inputs: Record<string, InputValue> | undefined,
  providerId: string,
  symbol: string,
  onLook: (look: ScriptLook) => void,
  again?: unknown // read again when it changes
): ScriptLook | string | null {
  const [look, setLook] = useState<ScriptLook | string | null>(null)
  const latest = useRef(onLook)
  latest.current = onLook
  const code = script?.code
  const inputsKey = JSON.stringify(inputs ?? {})
  useEffect(() => {
    if (code === undefined) return
    let cancelled = false
    setLook(null)
    void loadPlots(code, JSON.parse(inputsKey), providerId, symbol).then((r) => {
      if (cancelled) return
      setLook(r)
      if (typeof r !== 'string') latest.current(r)
    })
    return () => {
      cancelled = true
    }
  }, [code, inputsKey, providerId, symbol, again])
  return look
}
