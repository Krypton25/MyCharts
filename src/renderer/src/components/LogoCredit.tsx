import { t } from '../i18n'
import { LOGO_CREDIT_URL } from '../../../shared/logos'
import { COIN_CREDIT_URL } from '../../../shared/btcSources'

// Links the free sources ask for where their logos and coin data are shown
function LogoCredit(): React.JSX.Element {
  return (
    <div className="logo-credit">
      <a href={LOGO_CREDIT_URL} target="_blank" rel="noreferrer">
        {t('logoCredit')}
      </a>
      {' · '}
      <a href={COIN_CREDIT_URL} target="_blank" rel="noreferrer">
        {t('logoCreditCoins')}
      </a>
    </div>
  )
}

export default LogoCredit
