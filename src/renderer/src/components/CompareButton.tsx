import { t } from '../i18n'
import { usePopover } from '../lib/usePopover'
import SymbolSearch from './SymbolSearch'
import type { ProviderInfo } from '../../../shared/types'

// "+" at the top of the chart: a small search whose result is stacked on the chart as a line (see useCompare)
function CompareButton({
  providers,
  onPick
}: {
  providers: ProviderInfo[]
  onPick: (providerId: string, symbol: string) => void
}): React.JSX.Element {
  const pop = usePopover()
  return (
    <div className="cmp-add" ref={pop.ref}>
      <button
        className={'cell-max' + (pop.open ? ' on' : '')}
        title={t('cmpAddTip')}
        onClick={() => pop.setOpen(!pop.open)}
      >
        +<span className="cmp-add-text">&nbsp;{t('cmpAdd')}</span>
      </button>
      {pop.open && (
        <div className="cmp-pop" ref={pop.popRef}>
          <SymbolSearch
            providers={providers}
            providerId=""
            symbol=""
            autoFocus
            onSelect={(providerId, symbol) => {
              onPick(providerId, symbol)
              pop.setOpen(false)
            }}
          />
        </div>
      )}
    </div>
  )
}

export default CompareButton
