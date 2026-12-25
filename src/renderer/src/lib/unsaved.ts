import { useCallback, useRef } from 'react'
import { askConfirm } from '../components/ConfirmHost'
import { t } from '../i18n'

// What holds a script editor: closing it, going back or opening another script asks first when the code was not saved
export function useUnsaved(): {
  onDirty: (dirty: boolean) => void // given to the editor
  leave: (then: () => void) => void
} {
  const dirty = useRef(false)
  const onDirty = useCallback((d: boolean): void => {
    dirty.current = d
  }, [])
  const leave = useCallback((then: () => void): void => {
    if (!dirty.current) return then()
    void askConfirm(t('indLeaveUnsaved'), { yes: t('indLeaveYes') }).then((ok) => {
      if (!ok) return
      dirty.current = false
      then()
    })
  }, [])
  return { onDirty, leave }
}
