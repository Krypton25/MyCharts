import { t } from '../i18n'
import { EDITION } from '../../../shared/edition'
import { NEWS_REGIONS, isNewsRegion, type NewsRegion } from '../../../shared/news'
import { useOnline } from '../lib/online'
import { usePref } from '../lib/usePref'
import { useKept } from '../lib/useKept'
import { formatNewsTime } from '../lib/format'
import { formatter } from '../lib/localeSettings'
import { RefreshIcon } from './Icons'

const labelOf = (id: NewsRegion): string => NEWS_REGIONS.find((r) => r.id === id)?.label ?? id

// "5 min", "3 h", then the date
function ago(timeSec: number | undefined): string {
  if (timeSec === undefined) return ''
  const min = Math.max(0, Math.round((Date.now() / 1000 - timeSec) / 60))
  if (min < 60) return `${min} min`
  if (min < 24 * 60) return `${Math.round(min / 60)} h`
  return formatter({ month: 'short', day: 'numeric' }).format(timeSec * 1000)
}

// Market overview > News: the latest headlines of free news feeds with their first lines, by region
function MarketNews(): React.JSX.Element {
  const [saved, setRegion] = usePref<NewsRegion>('moNewsRegion', 'all')
  const region: NewsRegion = isNewsRegion(saved) ? saved : 'all'
  const online = useOnline()
  const { data, error, old, busy, reload } = useKept(
    `news|${region}`,
    () => window.api.marketNews(region),
    5 * 60_000
  )

  return (
    <>
      <div className="mo-tabs" role="tablist">
        {NEWS_REGIONS.map((x) => (
          <button
            key={x.id}
            type="button"
            role="tab"
            aria-selected={region === x.id}
            className={'mo-tab' + (region === x.id ? ' active' : '')}
            onClick={() => setRegion(x.id)}
          >
            {x.label}
          </button>
        ))}
        <button
          type="button"
          className={'mo-tab mn-refresh refresh-btn' + (busy ? ' busy' : '')}
          title={t('mnRefresh')}
          aria-label={t('mnRefresh')}
          disabled={busy || !online}
          onClick={reload}
        >
          <RefreshIcon />
        </button>
      </div>
      {!online && <div className="offline-note">⚠ {t('offlineNote')}</div>}
      <div className="mn-list">
        {old !== null && (
          <div className="wl-hint small" title={error ?? undefined}>
            {t('keptOld').replace('{time}', formatNewsTime(old))}
          </div>
        )}
        {data?.items.map((item) => (
          <a
            key={item.url}
            className="mn-item"
            href={item.url}
            target="_blank"
            rel="noreferrer"
            title={item.url}
          >
            <span className="mn-title">{item.title}</span>
            <span className="mn-meta">
              {[item.publisher, region === 'all' ? labelOf(item.region) : null, ago(item.time)]
                .filter(Boolean)
                .join(' · ')}
            </span>
            {item.summary && <span className="mn-summary">{item.summary}</span>}
          </a>
        ))}
        {busy && !data && <div className="wl-hint small">{t('loading')}</div>}
        {error && !data && <div className="wl-hint small">{error}</div>}
        {data?.items.length === 0 && <div className="wl-hint small">{t('mnEmpty')}</div>}
        {data && data.failed.length > 0 && (
          <div className="wl-hint small">
            {t('mnFailed')} {data.failed.join(', ')}
          </div>
        )}
        <div className="mn-source">
          {t('mnSource')}{' '}
          {EDITION.newsCredit && (
            <a href={EDITION.newsCredit.url} target="_blank" rel="noreferrer">
              {EDITION.newsCredit.name}
            </a>
          )}
        </div>
      </div>
    </>
  )
}

export default MarketNews
