import { lazy, Suspense, type ComponentProps } from 'react'
import { t } from '../i18n'

// Monaco (a few megabytes) is loaded the first time an editor is shown, not when the window opens
const PineEditorImpl = lazy(() => import('./PineEditor'))
const PineDiffImpl = lazy(() => import('./PineDiff'))

const waiting = <div className="pane-empty">{t('loading')}</div>

export function PineEditor(props: ComponentProps<typeof PineEditorImpl>): React.JSX.Element {
  return (
    <Suspense fallback={waiting}>
      <PineEditorImpl {...props} />
    </Suspense>
  )
}

export function PineDiff(props: ComponentProps<typeof PineDiffImpl>): React.JSX.Element {
  return (
    <Suspense fallback={waiting}>
      <PineDiffImpl {...props} />
    </Suspense>
  )
}
