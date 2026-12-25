import { useState } from 'react'
import { t } from '../i18n'
import SettingHeader from './SettingHeader'
import SourceHealthLine from './SourceHealthLine'
import { FEATURE_TEXT, featuresOf, setServiceList, useServices } from '../lib/keyFeatures'
import { blockId } from '../lib/settingsBlocks'
import type { ProviderInfo } from '../../../shared/types'
import { errorText } from '../../../shared/values'

interface DataSourcesSectionProps {
  providers: ProviderInfo[]
  onProvidersChange: (providers: ProviderInfo[]) => void
}

// API keys of the data sources that need one. The keys are sent to the main process and stored encrypted there;
// they are never read back (the field stays empty, only the status shows whether a key is set).
function SourceRow<
  T extends {
    id: string
    name: string
    available?: boolean
    keyFields?: { id: string; label: string }[]
  }
>({
  provider,
  onChange,
  save,
  clear,
  test,
  note
}: {
  provider: T
  onChange: (p: T[]) => void
  save: (id: string, values: Record<string, string>) => Promise<T[]>
  clear: (id: string) => Promise<T[]>
  test?: (id: string) => Promise<{ ok: boolean; message: string }>
  note?: string
}): React.JSX.Element {
  const fields = provider.keyFields ?? []
  const gives = featuresOf(provider.id)
  const [values, setValues] = useState<Record<string, string>>({})
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [verdict, setVerdict] = useState<{ ok: boolean; message: string } | null>(null)
  const filled = fields.every((f) => (values[f.id] ?? '').trim() !== '')

  const run = async (job: () => Promise<T[]>): Promise<void> => {
    setBusy(true)
    setError(null)
    try {
      onChange(await job())
      setValues({})
    } catch (e) {
      setError(errorText(e))
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="ds-source">
      <div className="ds-source-head">
        <span className="ds-source-name">{provider.name}</span>
        <span className={provider.available ? 'ds-status ok' : 'ds-status'}>
          {provider.available ? t('keySet') : t('keyMissing')}
        </span>
      </div>
      <div className="ds-source-fields">
        {fields.map((f) => (
          <input
            key={f.id}
            type="password"
            autoComplete="off"
            spellCheck={false}
            placeholder={f.label}
            value={values[f.id] ?? ''}
            onChange={(e) => setValues((v) => ({ ...v, [f.id]: e.target.value }))}
          />
        ))}
        <button
          className="seg-btn"
          disabled={busy || !filled}
          onClick={() => void run(() => save(provider.id, values))}
        >
          {t('tplSave')}
        </button>
        <button
          className="seg-btn"
          disabled={busy || !provider.available}
          onClick={() => void run(() => clear(provider.id))}
        >
          {t('keyClear')}
        </button>
        {test && (
          <button
            className="seg-btn"
            disabled={busy}
            title={t('keyTestTip')}
            onClick={() => {
              setBusy(true)
              setVerdict(null)
              void test(provider.id)
                .then(setVerdict)
                .catch((e) => setVerdict({ ok: false, message: errorText(e) }))
                .finally(() => setBusy(false))
            }}
          >
            {t('keyTest')}
          </button>
        )}
      </div>
      {gives.length > 0 && (
        <div className="ds-gives">
          <span>{t('keyGives')}</span>
          <ul>
            {gives.map((f) => (
              <li
                key={f}
                title={t(FEATURE_TEXT[f].more)}
                className={provider.available ? 'on' : ''}
              >
                {t(FEATURE_TEXT[f].title)}
              </li>
            ))}
          </ul>
        </div>
      )}
      {note && <div className="wl-hint small">{note}</div>}
      {verdict && <div className={verdict.ok ? 'ds-status ok' : 'ds-error'}>{verdict.message}</div>}
      {error && <div className="ds-error">{error}</div>}
    </div>
  )
}

function DataSourcesSection({
  providers,
  onProvidersChange
}: DataSourcesSectionProps): React.JSX.Element | null {
  const keyed = providers.filter((p) => p.needsKey)
  const services = useServices()
  if (keyed.length === 0 && services.length === 0) return null
  return (
    <div className="setting" id={blockId('keys')}>
      <SettingHeader title={t('dataSources')} info={t('dataSourcesHint')} />
      <SourceHealthLine />
      <details className="ds-explain">
        <summary>{t('keysExplainTitle')}</summary>
        <ul>
          {(['keysExplain1', 'keysExplain5'] as const).map((k) => (
            <li key={k}>{t(k)}</li>
          ))}
        </ul>
      </details>
      {!window.api.remote && (
        <>
          {keyed.map((p) => (
            <SourceRow
              key={p.id}
              provider={p}
              onChange={onProvidersChange}
              save={(id, values) => window.api.setProviderKeys({ providerId: id, values })}
              clear={(id) => window.api.clearProviderKeys(id)}
            />
          ))}
          {services.map((s) => (
            <SourceRow
              key={s.id}
              provider={s}
              onChange={setServiceList}
              save={(id, values) => window.api.services.setKeys({ providerId: id, values })}
              clear={(id) => window.api.services.clearKeys(id)}
              test={s.id === 'fred' ? (id) => window.api.services.test(id) : undefined}
              note={s.id === 'fred' ? t('fredNote') : undefined}
            />
          ))}
        </>
      )}
    </div>
  )
}

export default DataSourcesSection
