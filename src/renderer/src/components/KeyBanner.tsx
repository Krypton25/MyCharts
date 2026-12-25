import { t } from '../i18n'
import type { KeyedFeature } from '../../../shared/edition'
import { FEATURE_TEXT, KEY_OWNERS, featuresOf, useMissingKeys } from '../lib/keyFeatures'
import { openSettings } from '../lib/settingsBlocks'

// In the place of a feature that is off for want of a key: what it is, which key turns it on, where to get one.
// Nothing once a key is there, or where the feature needs none.
function KeyBanner({
  feature,
  onClose
}: {
  feature: KeyedFeature
  onClose?: () => void
}): React.JSX.Element | null {
  const missing = useMissingKeys(feature)
  if (!missing) return null
  const { title, more } = FEATURE_TEXT[feature]
  const names = missing.map((id) => KEY_OWNERS[id].name).join(t('keyOr'))
  const also = featuresOf(missing[0])
    .filter((f) => f !== feature)
    .map((f) => t(FEATURE_TEXT[f].title))
  return (
    <div className="key-banner" role="note">
      <div className="key-banner-head">
        <b>{t(title)}</b>
        {onClose && (
          <button type="button" className="icon-btn" aria-label={t('close')} onClick={onClose}>
            ×
          </button>
        )}
      </div>
      <span className="key-banner-needs">{t('keyNeeds').replace('{key}', names)}</span>
      <span>{t(more)}</span>
      {also.length > 0 && (
        <span className="key-banner-also">
          {t('keyAlso')
            .replace('{key}', KEY_OWNERS[missing[0]].name)
            .replace('{list}', also.join(' · '))}
        </span>
      )}
      <div className="key-banner-actions">
        {window.api.remote ? (
          <span>{t('keyOnComputer')}</span>
        ) : (
          <button type="button" className="pill on" onClick={() => openSettings('keys')}>
            {t('keyEnter')}
          </button>
        )}
        {missing.map((id) => (
          <a key={id} href={KEY_OWNERS[id].url} target="_blank" rel="noreferrer">
            {t('keyGet').replace('{key}', KEY_OWNERS[id].name)}
          </a>
        ))}
      </div>
    </div>
  )
}

export default KeyBanner
