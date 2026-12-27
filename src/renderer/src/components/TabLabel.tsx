import type { QuoteResult } from '../../../shared/watchlists'
import { formatPercent, formatPrice } from '../lib/format'
import { badgeNamesSymbol, isBadge } from '../lib/symbolBadge'
import { useSymbolLogo } from '../lib/symbolLogos'
import type { TabTitle } from '../lib/tabTitle'
import { LogoImage } from './SymbolLogo'

// Title of a chart tab: logo, ticker, last price, change of the day, as chosen in Settings.
// A tab is never left empty: the ticker comes back while nothing else has something to show
// (most drawn badges do not tell which symbol it is).
function TabLabel({
  name,
  providerId,
  symbol,
  show,
  quote
}: {
  name: string
  providerId: string
  symbol: string
  show: TabTitle
  quote?: QuoteResult
}): React.JSX.Element {
  const logo = useSymbolLogo(providerId, symbol, show.logo)
  const named = logo !== null && (!isBadge(logo) || badgeNamesSymbol(providerId))
  const price = show.price && quote?.ok ? quote.last : null
  const change = show.change && quote?.ok ? quote.changePct : null
  return (
    <>
      {logo && <LogoImage src={logo} />}
      {(show.ticker || (!named && price === null && change === null)) && (
        <span className="wtab-name">{name}</span>
      )}
      {price !== null && <span className="wtab-price">{formatPrice(price)}</span>}
      {change !== null && (
        <span className={'wtab-chg ' + (change >= 0 ? 'up' : 'down')}>{formatPercent(change)}</span>
      )}
    </>
  )
}

export default TabLabel
