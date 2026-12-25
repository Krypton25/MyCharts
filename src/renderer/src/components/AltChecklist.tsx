import { t } from '../i18n'
import { usePref } from '../lib/usePref'
import InfoDot from './InfoDot'
import { formatPercent } from '../lib/format'
import { useKept } from '../lib/useKept'

// Wide tile of the crypto panel, under the two gauges: six classic conditions of an alt season, each passed or
// not. Folded it shows the score; unfolded, each condition with its current value and its threshold. The
// thresholds and formulas follow a public checklist (thealtsignal.com, source on GitHub): alt season = all six.

type CriterionId = 'BtcDom' | 'EthBtc' | 'Fear' | 'BtcRoi' | 'Top10' | 'AltVol'

interface Criterion {
  id: CriterionId
  value: number | null
  target: string
  pass: (v: number) => boolean
  format: (v: number) => string
}

const signed = (v: number): string => formatPercent(v, 1)

function AltChecklist({
  btcDominance,
  fearGreed
}: {
  btcDominance?: number
  fearGreed?: number
}): React.JSX.Element {
  const [open, setOpen] = usePref<boolean>('altChecklistOpen', false)
  const state = useKept('altChecklist', () => window.api.cryptoAltChecklist(), 5 * 60_000)
  const data = state.data?.data
  const error = state.error

  const criteria: Criterion[] = [
    {
      id: 'BtcDom',
      value: btcDominance ?? null,
      target: '< 45%',
      pass: (v) => v < 45,
      format: (v) => `${v.toFixed(1)}%`
    },
    {
      id: 'EthBtc',
      value: data?.ethBtc ?? null,
      target: '> 0.07',
      pass: (v) => v > 0.07,
      format: (v) => v.toFixed(5)
    },
    {
      id: 'Fear',
      value: fearGreed ?? null,
      target: '> 65',
      pass: (v) => v > 65,
      format: (v) => String(Math.round(v))
    },
    {
      id: 'BtcRoi',
      value: data?.btcRoi30d ?? null,
      target: '< 0%',
      pass: (v) => v < 0,
      format: signed
    },
    {
      id: 'Top10',
      value: data?.top10VsBtc30d ?? null,
      target: '> +10%',
      pass: (v) => v > 10,
      format: signed
    },
    {
      id: 'AltVol',
      value: data?.altVolumeShare ?? null,
      target: '> 60%',
      pass: (v) => v > 60,
      format: (v) => `${v.toFixed(1)}%`
    }
  ]
  const passed = criteria.map((c) => (c.value === null ? null : c.pass(c.value)))
  const score = passed.filter((p) => p === true).length
  const known = passed.filter((p) => p !== null).length
  const verdict = score === criteria.length ? 'altChkYes' : score >= 4 ? 'altChkClose' : 'altChkNo'

  return (
    <div className={'asc' + (open ? ' open' : '')}>
      <div
        className="asc-head"
        role="button"
        tabIndex={0}
        aria-expanded={open}
        onClick={() => setOpen(!open)}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault()
            setOpen(!open)
          }
        }}
      >
        <span className="asc-caret">{open ? '▾' : '▸'}</span>
        <span className="asc-title">{t('altChkTitle')}</span>
        <span className="asc-dots">
          {passed.map((p, i) => (
            <i key={criteria[i].id} className={p === null ? '' : p ? 'pass' : 'fail'} />
          ))}
        </span>
        <b className="asc-score">
          {score}/{criteria.length}
        </b>
        <span className={'asc-verdict ' + verdict}>{known > 0 ? t(verdict) : '—'}</span>
        <span onClick={(e) => e.stopPropagation()}>
          <InfoDot align="right" text={t('altChkTip')} />
        </span>
      </div>
      {open && (
        <table className="asc-table">
          <thead>
            <tr>
              <th />
              <th>{t('altChkNow')}</th>
              <th>{t('altChkTarget')}</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {criteria.map((c, i) => (
              <tr key={c.id} title={t(`altChk${c.id}Tip`)}>
                <td>{t(`altChk${c.id}`)}</td>
                <td>{c.value === null ? '—' : c.format(c.value)}</td>
                <td>{c.target}</td>
                <td className={passed[i] === null ? '' : passed[i] ? 'pass' : 'fail'}>
                  {passed[i] === null ? '?' : passed[i] ? '✓' : '✗'}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      {open && error && <div className="wl-hint small">{error}</div>}
    </div>
  )
}

export default AltChecklist
