import { t } from '../i18n'
import { delayLabel } from '../lib/dataDelay'

// After a ticker in the watchlists: D (colour of the legend's delay badge) when the source says this symbol is
// served late. Nothing when it is real time or unknown.
function DelayMark({ minutes }: { minutes?: number }): React.JSX.Element | null {
  if (minutes === undefined || !(minutes > 0)) return null
  return (
    <span className="wl-delay-d" title={t('delayAnnounced').replace('{n}', delayLabel(minutes))}>
      D
    </span>
  )
}

export default DelayMark
