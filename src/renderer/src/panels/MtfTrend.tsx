import { timeframeSeconds } from '../../../shared/timeframes'
import { useState } from 'react'
import { t } from '../i18n'
import NumberInput from '../components/NumberInput'
import { formatPrice } from '../lib/format'
import { timeframeLabel } from '../lib/timeframes'
import {
  DEFAULT_TREND_SETTINGS,
  TREND_MA_DEF,
  type TfAnalysis,
  type TrendSettings
} from '../../../shared/mtf'
import { arrowGlyph, biasClass, biasKey, fmtPct } from './mtfFormat'

// Trend dashboard (native port of the user's Pine concept): one row per timeframe, longest first. The timeframe
// cell is coloured by the vote of the moving averages, then one arrow per average (green up, red down, grey flat),
// then the close against its RMA 14 and the matrix verdict that combines both.
export function TrendDashboard({
  analyses,
  settings,
  onSettings
}: {
  analyses: TfAnalysis[]
  settings: TrendSettings
  onSettings: (s: TrendSettings) => void
}): React.JSX.Element {
  const [editing, setEditing] = useState(false)
  const mas = settings.mas.filter((m) => m.on)
  const rows = [...analyses].sort((a, b) => timeframeSeconds(b.tf) - timeframeSeconds(a.tf))
  return (
    <>
      <div className="mtf-trend-bar">
        <span className="mtf-val none">{t('mtfTrendRuleShort')}</span>
        <button className={'pill' + (editing ? ' on' : '')} onClick={() => setEditing(!editing)}>
          {t('mtfTrendSettings')}
        </button>
      </div>
      {editing && <TrendSettingsEditor value={settings} onChange={onSettings} />}
      <div className="h-scroll">
        <table className="mtf-detail mtf-trend">
          <thead>
            <tr>
              <th title={t('mtfTrendTfTip')}>TF</th>
              {mas.map((m) => (
                <th key={m.id}>{TREND_MA_DEF[m.id].label.replace(' ', '')}</th>
              ))}
              <th title={t('mtfColVsRmaTip')}>{t('mtfColVsRma')}</th>
              <th title={t('mtfTrendRule')}>{t('mtfColVerdict')}</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((a) => {
              const tr = a.trend
              const testing = Math.abs(tr.distRmaAtr) < 0.3
              return (
                <tr key={a.tf}>
                  <th
                    className={'mtf-trend-tf ' + biasClass(tr.maVote)}
                    title={`${t('mtfMaVote')}: ${tr.ups} ↗ · ${tr.downs} ↘ · ${tr.flats} →`}
                  >
                    {timeframeLabel(a.tf)}
                  </th>
                  {tr.mas.map((m) => (
                    <td
                      key={m.id}
                      className={'mtf-trend-cell ' + (m.dir === null ? 'na' : biasClass(m.dir))}
                      title={
                        m.slopePct === null
                          ? t('mtfTrendNa')
                          : `${TREND_MA_DEF[m.id].label}: ${fmtPct(m.slopePct)} / ${settings.slopeBars} ${t('mtfBars').toLowerCase()} · ${t('mtfThreshold')} ${m.threshold.toFixed(3)}%`
                      }
                    >
                      {m.dir === null ? '·' : arrowGlyph(m.dir)}
                    </td>
                  ))}
                  <td>
                    <span
                      className={'mtf-val ' + (testing ? 'warn' : biasClass(tr.priceSide))}
                      title={`RMA 14 = ${formatPrice(tr.rma14)} · ${tr.distRmaAtr.toFixed(1)} ATR · ${tr.barsOnSide} ${t('mtfBars').toLowerCase()}`}
                    >
                      {testing ? t('mtfTesting') : fmtPct(tr.distRmaPct)}
                    </span>
                  </td>
                  <td>
                    <span
                      className={'mtf-val chip ' + biasClass(tr.bias)}
                      title={t('mtfTrendRule')}
                    >
                      {t(biasKey(tr.bias))}
                    </span>
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
    </>
  )
}

function TrendSettingsEditor({
  value,
  onChange
}: {
  value: TrendSettings
  onChange: (s: TrendSettings) => void
}): React.JSX.Element {
  const setMa = (i: number, patch: Partial<TrendSettings['mas'][number]>): void =>
    onChange({ ...value, mas: value.mas.map((m, j) => (j === i ? { ...m, ...patch } : m)) })
  return (
    <div className="mtf-trend-settings">
      <label title={t('mtfSlopeBarsTip')}>
        {t('mtfSlopeBars')}
        <NumberInput
          value={value.slopeBars}
          min={1}
          max={50}
          integer
          onChange={(slopeBars) => onChange({ ...value, slopeBars })}
        />
      </label>
      <div className="mtf-trend-ma-grid">
        <span />
        <span className="mtf-val none" title={t('mtfThresholdTip')}>
          {t('mtfThreshold')} %
        </span>
        {value.mas.map((m, i) => (
          <MaRow
            key={m.id}
            m={m}
            onToggle={(on) => setMa(i, { on })}
            onThreshold={(threshold) => setMa(i, { threshold })}
          />
        ))}
      </div>
      <div className="mtf-trend-settings-foot">
        <span className="mtf-val none">{t('mtfThresholdScale')}</span>
        <button className="pill" onClick={() => onChange(DEFAULT_TREND_SETTINGS)}>
          {t('mtfTrendReset')}
        </button>
      </div>
    </div>
  )
}

function MaRow({
  m,
  onToggle,
  onThreshold
}: {
  m: TrendSettings['mas'][number]
  onToggle: (on: boolean) => void
  onThreshold: (v: number) => void
}): React.JSX.Element {
  return (
    <>
      <label>
        <input type="checkbox" checked={m.on} onChange={(e) => onToggle(e.target.checked)} />
        {TREND_MA_DEF[m.id].label}
      </label>
      <NumberInput
        value={m.threshold}
        min={0}
        max={100}
        step={0.01}
        disabled={!m.on}
        onChange={onThreshold}
      />
    </>
  )
}
