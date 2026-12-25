import { t } from '../i18n'
import { FEW } from '../lib/seasonality'
import type { Center } from '../../../shared/seasonality'
import type { Detail } from './seasonalityDetail'

// Pieces shared by the sections of the Seasonality tab

// Two or three choices side by side
export function Choice<T extends string>({
  value,
  options,
  title,
  onChange
}: {
  value: T
  options: readonly { id: T; label: string }[]
  title?: string
  onChange: (v: T) => void
}): React.JSX.Element {
  return (
    <span className="sea-choice" role="group" title={title}>
      {options.map((o) => (
        <button
          key={o.id}
          className={'pill' + (o.id === value ? ' on' : '')}
          aria-pressed={o.id === value}
          onClick={() => onChange(o.id)}
        >
          {o.label}
        </button>
      ))}
    </span>
  )
}

export function CenterChoice({
  value,
  onChange
}: {
  value: Center
  onChange: (c: Center) => void
}): React.JSX.Element {
  return (
    <Choice
      value={value}
      title={t('seaCenterTip')}
      options={[
        { id: 'average', label: t('seaAverage') },
        { id: 'median', label: t('seaMedian') }
      ]}
      onChange={onChange}
    />
  )
}

// How many past periods stand behind a figure; orange when few
export function Count({ n, title }: { n: number; title?: string }): React.JSX.Element {
  return (
    <span className={'sea-n' + (n < FEW ? ' few' : '')} title={title ?? t('seaNTip')}>
      n {n.toLocaleString('en-US')}
    </span>
  )
}

// --- Bars ---

export interface Bar {
  key: number
  label: string
  value: number
  tip: string
  tone: 'up' | 'down' | 'plain' | 'dim'
  detail?: Detail
}

// Vertical bars from a zero line. max: top of the scale (else the largest value); mark: a dashed line at that value.
// More than 24 bars: one label out of five.
export function Bars({
  bars,
  format,
  max,
  mark,
  onOpen
}: {
  bars: readonly Bar[]
  format: (v: number) => string
  max?: number
  mark?: number
  onOpen?: (e: React.MouseEvent<HTMLElement>, d: Detail) => void
}): React.JSX.Element {
  const top = max ?? Math.max(0, ...bars.map((b) => b.value))
  const bottom = Math.min(0, ...bars.map((b) => b.value))
  const span = top - bottom || 1
  const at = (v: number): number => ((v - bottom) / span) * 100
  const step = bars.length > 24 ? 5 : 1
  return (
    <div className="sea-bars">
      <div className="sea-scale">
        <span>{top > 0 ? format(top) : ''}</span>
        <span>{bottom < 0 ? format(bottom) : ''}</span>
      </div>
      <div className="sea-plot" style={{ gap: bars.length > 24 ? 1 : undefined }}>
        <span className="sea-zero" style={{ bottom: `${at(0)}%` }} />
        {mark !== undefined && <span className="sea-mark" style={{ bottom: `${at(mark)}%` }} />}
        {bars.map((b) => (
          <button
            key={b.key}
            className="sea-col"
            title={b.tip}
            onClick={(e) => b.detail && onOpen?.(e, b.detail)}
          >
            <span
              className={`sea-bar ${b.tone}`}
              style={{
                bottom: `${at(Math.min(0, b.value))}%`,
                height: `${(Math.abs(b.value) / span) * 100}%`
              }}
            />
          </button>
        ))}
      </div>
      <div className="sea-labels" style={{ gap: bars.length > 24 ? 1 : undefined }}>
        {bars.map((b, i) => (
          <span key={b.key}>{i % step === 0 ? b.label : ''}</span>
        ))}
      </div>
    </div>
  )
}
