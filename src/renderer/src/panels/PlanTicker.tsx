import { useRef, useState } from 'react'
import { useProviders } from '../lib/useProviders'
import { t } from '../i18n'
import SymbolResults from '../components/SymbolResults'
import { symbolLabel } from '../lib/symbolLabel'
import { useSymbolSearch, type Hit } from '../lib/useSymbolSearch'

export interface Ticker {
  providerId: string
  symbol: string
}

// Ticker field of the Plan check: shows the ticker rated; typing searches every source, a pick replaces it
function PlanTicker({
  ticker,
  onPick
}: {
  ticker: Ticker
  onPick: (ticker: Ticker) => void
}): React.JSX.Element {
  const providers = useProviders()
  const [text, setText] = useState<string | null>(null) // null = not searching
  const inputRef = useRef<HTMLInputElement>(null)
  const resultsRef = useRef<HTMLDivElement>(null)
  const query = (text ?? '').trim()
  const { results, active, setActive, keys, searching, error, unanswered } = useSymbolSearch({
    query,
    targets: providers.filter((p) => p.available !== false),
    wanted: query !== '',
    listRef: resultsRef
  })
  const pick = (hit: Hit): void => {
    onPick({ providerId: hit.providerId, symbol: hit.symbol })
    setText(null)
    inputRef.current?.blur()
  }
  const onKeyDown = (e: React.KeyboardEvent<HTMLInputElement>): void => {
    if (keys(e, (hit) => hit && pick(hit))) return
    if (e.key === 'Escape') e.currentTarget.blur()
  }
  return (
    <div className="pc-ticker">
      <input
        className="st-input"
        ref={inputRef}
        spellCheck={false}
        value={text ?? symbolLabel(ticker.providerId, ticker.symbol)}
        title={t('pcTickerTip')}
        aria-label={t('pcTicker')}
        onFocus={(e) => e.currentTarget.select()}
        onChange={(e) => setText(e.target.value)}
        onBlur={() => setText(null)}
        onKeyDown={onKeyDown}
      />
      {query !== '' && (
        <div className="wl-drop">
          <SymbolResults
            results={results}
            active={active}
            setActive={setActive}
            searching={searching}
            error={error}
            unanswered={unanswered}
            providers={providers}
            onPick={pick}
            listRef={resultsRef}
          />
        </div>
      )}
    </div>
  )
}

export default PlanTicker
