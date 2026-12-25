import { askConfirm, showNotice } from '../components/ConfirmHost'
import { t } from '../i18n'
import type { Drawing } from '../../../shared/drawings'
import type { DrawingsApi } from './useDrawings'

// One rule for every save under a name (scripts, indicator and layout templates, drawing templates, profiles,
// screens): a name already used asks whether to replace what is saved under it. Names compare without case and
// with runs of spaces as one.
export const sameName = (a: string, b: string): boolean =>
  a.replace(/\s+/g, ' ').trim().toLowerCase() === b.replace(/\s+/g, ' ').trim().toLowerCase()

export function findByName<T extends { name: string }>(
  list: readonly T[],
  name: string
): T | undefined {
  return list.find((x) => sameName(x.name, name))
}

// true = replace it; false = keep what is saved and do nothing
export function askOverwrite(name: string): Promise<boolean> {
  return askConfirm(t('nameTakenReplace').replace('{name}', name.trim()), { yes: t('replaceBtn') })
}

// The look of a drawing saved as a template of its tool; a name already used asks whether to replace that one.
// false: nothing was saved
export async function saveDrawingTemplate(
  drawings: DrawingsApi,
  d: Drawing,
  name: string
): Promise<boolean> {
  const saved = drawings.saveTemplate(d, name)
  if (saved === 'full') showNotice(t('tplFull'))
  if (saved !== 'taken') return saved === 'ok'
  const same = findByName(drawings.templates[d.kind] ?? [], name)
  if (!same || !(await askOverwrite(name))) return false
  drawings.updateTemplate(d, same.id)
  return true
}
