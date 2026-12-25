import { t } from '../i18n'
import { SOURCE_DOCS, SOURCE_GROUPS, type SourceGroup } from '../lib/providerDocs'
import SettingHeader from './SettingHeader'

const GROUP_TITLE: Record<SourceGroup, 'provGroupStocks' | 'provGroupOther' | 'provGroupCrypto'> = {
  stocks: 'provGroupStocks',
  other: 'provGroupOther',
  crypto: 'provGroupCrypto'
}

// Table of the data sources of the app with what they give and what limits them (static text in lib/providerDocs.ts),
// in three sections: stocks, other market data, crypto.
// MAINTENANCE: when a feature starts using another source, add it to SOURCE_DOCS.
function ProvidersInfoSection(): React.JSX.Element {
  return (
    <div className="setting">
      <SettingHeader title={t('provInfoTitle')} info={t('provInfoHint')} />
      {SOURCE_GROUPS.map((g) => (
        <div key={g} className="ds-group">
          <div className="ds-group-title">{t(GROUP_TITLE[g])}</div>
          {SOURCE_DOCS.filter((s) => s.group === g).map((s) => (
            <div key={s.id} className="ds-source">
              <div className="ds-source-head">
                <span className="ds-source-name">{s.name}</span>
                <span className={s.key === 'free' ? 'ds-status' : 'ds-status ok'}>
                  {s.key === 'free' ? t('provNeedsKey') : t('provNoKey')}
                </span>
              </div>
              <div className="wl-hint small">{s.gives}</div>
              <div className="wl-hint small">
                <b>{t('provLimits')}</b> {s.limits}
              </div>
            </div>
          ))}
        </div>
      ))}
    </div>
  )
}

export default ProvidersInfoSection
