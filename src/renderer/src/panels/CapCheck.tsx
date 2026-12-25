import { t } from '../i18n'
import InfoDot from '../components/InfoDot'
import RefreshButton from '../components/RefreshButton'
import { usdShort } from '../lib/format'
import { answered, useKept } from '../lib/useKept'

const HOUR = 3600_000
const pct = (v: number | undefined): string => (v === undefined ? '—' : `${v.toFixed(2)}%`)

// Our TOTAL and dominances next to a reference, the biggest coins left out, and the rebuild button
function CapCheck(): React.JSX.Element {
  const { data, error, busy, reload } = useKept(
    'caps-check',
    () => answered(window.api.caps.check()),
    HOUR
  )
  const res = data?.value
  const problem = error ?? res?.error
  const [ours, theirs] = [res?.ours, res?.reference]
  return (
    <div className="oc-check">
      <div className="oc-check-head">
        <b>{t('capCheckTitle')}</b>
        <InfoDot text={[t('capCheckAbout1'), t('capCheckAbout2')]} align="right" />
        <RefreshButton busy={busy} onClick={reload} disabled={busy} />
        {!window.api.remote && (
          <button
            className="pill"
            title={t('capRebuildTip')}
            onClick={() => void window.api.caps.rebuild().then(() => setTimeout(reload, 1500))}
          >
            {t('capRebuild')}
          </button>
        )}
      </div>
      {busy && !res && <div className="wl-hint small">{t('loading')}</div>}
      {problem && <div className="wl-hint small">{problem}</div>}
      {ours && (
        <div className="h-scroll">
          <table className="oc-check-table">
            <thead>
              <tr>
                <th />
                <th>{t('capOurs')}</th>
                {theirs && <th>{t('capCheckRef')}</th>}
              </tr>
            </thead>
            <tbody>
              <tr>
                <td>TOTAL</td>
                <td>{usdShort(ours.total)}</td>
                {theirs && <td>{usdShort(theirs.total)}</td>}
              </tr>
              <tr>
                <td>BTC.D</td>
                <td>{pct(ours.btcD)}</td>
                {theirs && <td>{pct(theirs.btcD)}</td>}
              </tr>
              <tr>
                <td>ETH.D</td>
                <td>{pct(ours.ethD)}</td>
                {theirs && <td>{pct(theirs.ethD)}</td>}
              </tr>
              <tr>
                <td>{t('capCoins')}</td>
                <td>{ours.members}</td>
                {theirs && <td>{theirs.coins.toLocaleString('en-US')}</td>}
              </tr>
            </tbody>
          </table>
        </div>
      )}
      {ours && theirs && (
        <div className="oc-label">
          {t('capCoverage').replace('{pct}', ((ours.total / theirs.total) * 100).toFixed(1))}
        </div>
      )}
      {res && res.missing.length > 0 && (
        <div className="oc-check-missing">
          <span className="oc-label">{t('capMissing')}</span>
          {res.missing.map((m) => (
            <span key={m.symbol + m.name} className="oc-check-coin" title={m.name}>
              {m.symbol} <i>{usdShort(m.marketCap)}</i>
            </span>
          ))}
        </div>
      )}
    </div>
  )
}

export default CapCheck
