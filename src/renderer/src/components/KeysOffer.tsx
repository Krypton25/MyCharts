import { t } from '../i18n'
import { usePref } from '../lib/usePref'
import { EDITION } from '../../../shared/edition'
import { FEATURE_TEXT, KEY_OWNERS, featuresOf, useMissingKeys } from '../lib/keyFeatures'
import { openSettings } from '../lib/settingsBlocks'

// First start, once the terms are read: what the free keys add. Shown once; the banners say it again where it matters.
function KeysOffer(): React.JSX.Element | null {
  const [seen, setSeen, ready] = usePref<boolean>('keysOffered', false)
  const missing = useMissingKeys('stocksLive')
  if (!EDITION.offerKeys || !ready || seen || !missing) return null
  return (
    <div className="prebuild terms-notice">
      <b>{t('keysOfferTitle')}</b>
      <span className="wl-hint small">{t('keysOfferText')}</span>
      <ul className="keys-offer">
        {Object.entries(KEY_OWNERS).map(([id, owner]) => (
          <li key={id}>
            <a href={owner.url} target="_blank" rel="noreferrer">
              {owner.name}
            </a>
            <i className="keys-free">{t('keysOfferFree')}</i>
            <span>
              {featuresOf(id)
                .map((f) => t(FEATURE_TEXT[f].title))
                .join(' · ')}
            </span>
          </li>
        ))}
      </ul>
      <span className="terms-actions">
        <button className="link-btn" onClick={() => setSeen(true)}>
          {t('keysOfferLater')}
        </button>
        <button
          className="pill on"
          onClick={() => {
            setSeen(true)
            openSettings('keys')
          }}
        >
          {t('keysOfferEnter')}
        </button>
      </span>
    </div>
  )
}

export default KeysOffer
