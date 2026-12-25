import { t, type TextKey } from '../i18n'
import SettingHeader from './SettingHeader'
import { CREDITS, DATA_CREDITS } from '../lib/credits'
import { DATA_NOTICES } from '../lib/creditsEdition'
import { TermsLink } from './Terms'
import { LICENSE_NAME, SOURCE_URL } from '../../../shared/project'

// Short description of the parts of the app, with the details written out (no tooltips)
const PARTS: { title: TextKey; short: TextKey; more: TextKey; warn?: TextKey }[] = [
  { title: 'aboutChartT', short: 'aboutChart', more: 'aboutChartMore' },
  { title: 'aboutIndT', short: 'aboutInd', more: 'aboutIndMore' },
  { title: 'aboutPanelsT', short: 'aboutPanels', more: 'aboutPanelsMore' },
  { title: 'aboutSourcesT', short: 'aboutSources', more: 'aboutSourcesMore' },
  { title: 'aboutProfilesT', short: 'aboutProfiles', more: 'aboutProfilesMore' },
  { title: 'aboutServerT', short: 'aboutServer', more: 'aboutServerMore', warn: 'srvTokenWarn' },
  { title: 'aboutDataT', short: 'aboutData', more: 'aboutDataMore' }
]

function AboutSection(): React.JSX.Element {
  return (
    <>
      <div className="setting about-head">
        <SettingHeader title={t('aboutTitle')} />
        <div className="wl-hint">{t('aboutVersion').replace('{v}', __APP_VERSION__)}</div>
        <div className="wl-hint">{t('aboutIntro')}</div>
        <div className="wl-hint small">{t('aboutIntroMore')}</div>
        <div className="wl-hint">
          <TermsLink />
        </div>
      </div>
      {PARTS.map((p) => (
        <div className="setting" key={p.title}>
          <b>{t(p.title)}</b>
          <div className="wl-hint">{t(p.short)}</div>
          <div className="wl-hint small">{t(p.more)}</div>
          {p.warn && <div className="srv-warn">⚠ {t(p.warn)}</div>}
        </div>
      ))}
      <div className="setting">
        <b>{t('aboutLicenseT')}</b>
        <div className="wl-hint">{t('aboutLicense').replace('{license}', LICENSE_NAME)}</div>
        <div className="wl-hint">
          {SOURCE_URL ? (
            <a href={SOURCE_URL} target="_blank" rel="noreferrer">
              {t('aboutSource')}
            </a>
          ) : (
            t('aboutSourceSoon')
          )}
        </div>
        <div className="wl-hint">{t('aboutCredits')}:</div>
        <ul className="about-credits">
          {CREDITS.map((c) => (
            <li key={c.name}>
              <a href={c.url} target="_blank" rel="noreferrer">
                {c.name}
              </a>{' '}
              · {c.by} · {c.license}
            </li>
          ))}
        </ul>
        <div className="wl-hint small">{t('aboutCreditsMore')}</div>
      </div>
      <div className="setting">
        <b>{t('aboutDataCreditsT')}</b>
        <div className="wl-hint">{t('aboutDataCredits')}</div>
        <ul className="about-credits">
          {DATA_CREDITS.map((c) => (
            <li key={c.name}>
              <a href={c.url} target="_blank" rel="noreferrer">
                {c.name}
              </a>{' '}
              · {c.terms}
            </li>
          ))}
        </ul>
        {DATA_NOTICES.map((text) => (
          <div className="wl-hint small" key={text}>
            {text}
          </div>
        ))}
      </div>
    </>
  )
}

export default AboutSection
