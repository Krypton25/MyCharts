import { t } from '../i18n'
import { RefreshIcon } from './Icons'

// Manual refresh button that also tells a load is running: its arrow turns while `busy` (no second spinner next to it)
function RefreshButton({
  busy,
  onClick,
  title,
  disabled
}: {
  busy: boolean
  onClick: () => void
  title?: string
  disabled?: boolean
}): React.JSX.Element {
  return (
    <button
      className={'pill refresh-btn' + (busy ? ' busy' : '')}
      title={busy ? t('loading') : (title ?? t('wlRefresh'))}
      aria-busy={busy}
      disabled={disabled}
      onClick={onClick}
    >
      <RefreshIcon />
    </button>
  )
}

export default RefreshButton
