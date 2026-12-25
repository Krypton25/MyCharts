import { useEffect, useRef, useState } from 'react'
import { t } from '../i18n'
import { onAction } from '../lib/actions'
import { useDismiss } from '../lib/useDismiss'
import { useKeepInView } from '../lib/useKeepInView'
import type { ProviderInfo } from '../../../shared/types'
import CapturePanel from './CapturePanel'
import { CalcIcon, CameraIcon, MoreIcon } from './Icons'
import SymbolCalculator from './SymbolCalculator'

type Tool = 'calculator' | 'capture'

// ⋯ at the end of the top bar: the tools used now and then. A tool opens in place of the list, under the same
// button; the command palette opens it directly (lib/actions.ts).
function ToolsMenu({
  providers,
  onOpenSymbol
}: {
  providers: ProviderInfo[]
  onOpenSymbol: (providerId: string, symbol: string) => void
}): React.JSX.Element {
  const [view, setView] = useState<'list' | Tool | null>(null)
  const ref = useRef<HTMLDivElement>(null)
  const popRef = useRef<HTMLDivElement>(null)
  const close = (): void => setView(null)
  useKeepInView(popRef, view !== null)
  useDismiss(ref, view !== null, close)
  useEffect(
    () =>
      onAction((id) => {
        if (id === 'calculator' || id === 'capture') setView(id)
      }),
    []
  )

  return (
    <div className="ct-menu tools-menu" ref={ref}>
      <button
        type="button"
        className={'icon-btn bar-icon' + (view !== null ? ' open' : '')}
        title={t('toolsTip')}
        aria-label={t('toolsTip')}
        aria-expanded={view !== null}
        onClick={() => setView(view === null ? 'list' : null)}
      >
        <MoreIcon />
      </button>
      {view === 'list' && (
        <div className="ct-pop" ref={popRef}>
          <button className="ct-item" title={t('calcTip')} onClick={() => setView('calculator')}>
            <CalcIcon />
            <span>{t('toolsCalc')}</span>
          </button>
          <button className="ct-item" title={t('capTip')} onClick={() => setView('capture')}>
            <CameraIcon />
            <span>{t('toolsCapture')}</span>
          </button>
        </div>
      )}
      {view === 'calculator' && (
        <SymbolCalculator
          ref={popRef}
          providers={providers}
          onOpen={onOpenSymbol}
          onClose={close}
        />
      )}
      {view === 'capture' && <CapturePanel ref={popRef} />}
    </div>
  )
}

export default ToolsMenu
