import { t } from '../i18n'
import type { Unanswered } from '../lib/useSymbolSearch'

interface Props {
  sources: Unanswered[]
  nameOf: (id: string) => string
}

// Under the results of a search: the sources that failed while others answered, the reason in the tooltip
function SearchUnanswered({ sources, nameOf }: Props): React.JSX.Element | null {
  if (sources.length === 0) return null
  const names = sources.map((s) => nameOf(s.providerId))
  return (
    <div
      className="search-unanswered"
      title={sources.map((s, i) => `${names[i]}: ${s.error}`).join('\n')}
    >
      {t('searchNoAnswer').replace('{names}', names.join(', '))}
    </div>
  )
}

export default SearchUnanswered
