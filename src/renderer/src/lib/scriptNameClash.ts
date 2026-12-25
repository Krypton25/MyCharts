import type { ScriptDef } from '../../../shared/indicators'
import { askOverwrite, findByName } from './askOverwrite'

// Saving a new script under the name of one of the person's scripts (askOverwrite): the id to save under (the
// existing script's: its replaced code goes to its history), undefined for a free name, null when the person keeps
// the old one. Included scripts are not checked (a personal copy may share a name).
export async function idForName(
  scripts: ScriptDef[],
  name: string
): Promise<string | undefined | null> {
  const same = findByName(
    scripts.filter((s) => !s.builtin),
    name
  )
  if (!same) return undefined
  return (await askOverwrite(same.name)) ? same.id : null
}
