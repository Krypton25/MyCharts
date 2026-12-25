import { useMemo } from 'react'
import { sanitizeActive } from './useIndicatorManager'
import { sanitizeStyleTemplates, type StyleTemplate } from './styleTemplates'
import {
  sanitizeIndicatorTemplates,
  sanitizeLayoutTemplates,
  uniqueName,
  type IndicatorTemplate,
  type LayoutTemplate
} from './layoutState'
import { usePref } from './usePref'
import { newId } from '../../../shared/newId'

const MAX = 30

export type SaveResult = 'ok' | 'duplicate' | 'empty' | 'full' | 'unread'

type Named = { id: string; name: string }
type Body<T> = Omit<T, 'id' | 'name'>

export interface TemplateList<T extends Named> {
  list: T[]
  save: (name: string, body: Body<T>) => SaveResult
  overwrite: (id: string, body: Body<T>) => boolean // same name, what is on screen now
  remove: (id: string) => void
}

export interface TemplatesApi {
  indicators: TemplateList<IndicatorTemplate>
  layouts: TemplateList<LayoutTemplate>
  styles: TemplateList<StyleTemplate>
}

// One list of the profile, followed when another window changes it (its own older copy would erase the other's)
function useTemplateList<T extends Named>(
  key: string,
  sanitize: (raw: unknown) => T[]
): TemplateList<T> {
  const [raw, setRaw, ready] = usePref<unknown>(key, null)
  return useMemo(() => {
    const list = sanitize(raw)
    const write = (next: T[]): void => setRaw(next.length > 0 ? next : undefined)
    return {
      list,
      save: (name, body) => {
        const clean = name.replace(/\s+/g, ' ').trim().slice(0, 40)
        if (!ready) return 'unread'
        if (!clean) return 'empty'
        const names = list.map((x) => x.name)
        if (!uniqueName(names, clean)) return 'duplicate'
        if (list.length >= MAX) return 'full'
        write([...list, { ...body, id: newId(), name: clean } as T])
        return 'ok'
      },
      overwrite: (id, body) => {
        if (!list.some((x) => x.id === id)) return false
        write(list.map((x) => (x.id === id ? ({ ...body, id, name: x.name } as T) : x)))
        return true
      },
      remove: (id) => write(list.filter((x) => x.id !== id))
    }
  }, [raw, setRaw, ready, sanitize])
}

const readIndicators = (raw: unknown): IndicatorTemplate[] =>
  sanitizeIndicatorTemplates(raw, sanitizeActive)
const readLayouts = (raw: unknown): LayoutTemplate[] => sanitizeLayoutTemplates(raw, sanitizeActive)

// Saved selections of indicators, layouts of the grid and looks of the charts (per profile)
export function useTemplates(): TemplatesApi {
  const indicators = useTemplateList('indicatorTemplates', readIndicators)
  const layouts = useTemplateList('layoutTemplates', readLayouts)
  const styles = useTemplateList('styleTemplates', sanitizeStyleTemplates)
  return useMemo(() => ({ indicators, layouts, styles }), [indicators, layouts, styles])
}
