import { t } from '../i18n'

export interface ReplayState {
  phase: 'pick' | 'on'
  time: number // time of the last bar shown (phase "on")
  playing: boolean
  speed: number // bars per second
}

export const REPLAY_SPEEDS = [0.5, 1, 2, 5, 10, 30]

interface ReplayBarProps {
  replay: ReplayState
  atEnd: boolean
  atStart: boolean
  hidden: number // bars not shown yet
  onTogglePlay: () => void
  onStep: (delta: 1 | -1) => void
  onSpeed: (speed: number) => void
  onExit: () => void
}

// Controls of the bar replay, floating at the top of the chart
function ReplayBar({
  replay,
  atEnd,
  atStart,
  hidden,
  onTogglePlay,
  onStep,
  onSpeed,
  onExit
}: ReplayBarProps): React.JSX.Element {
  if (replay.phase === 'pick') {
    return (
      <div className="replay-bar">
        <span className="replay-msg">{t('replayPick')}</span>
        <button className="pill" onClick={onExit}>
          {t('replayCancel')}
        </button>
      </div>
    )
  }
  return (
    <div className="replay-bar">
      <button
        className="replay-btn"
        title={t('replayBack')}
        disabled={atStart}
        onClick={() => onStep(-1)}
      >
        ◀|
      </button>
      <button
        className="replay-btn play"
        title={replay.playing ? t('replayPause') : t('replayPlay')}
        disabled={atEnd}
        onClick={onTogglePlay}
      >
        {replay.playing ? '❚❚' : '▶'}
      </button>
      <button
        className="replay-btn"
        title={t('replayStep')}
        disabled={atEnd}
        onClick={() => onStep(1)}
      >
        |▶
      </button>
      <select
        className="tf-select"
        title={t('replaySpeed')}
        value={replay.speed}
        onChange={(e) => onSpeed(Number(e.target.value))}
      >
        {REPLAY_SPEEDS.map((s) => (
          <option key={s} value={s}>
            {s}/s
          </option>
        ))}
      </select>
      <span className="replay-msg dim">
        {atEnd ? t('replayAtEnd') : `${hidden} ${t('replayBars')}`}
      </span>
      <button className="pill" title={t('replayRealtime')} onClick={onExit}>
        {t('replayExit')} ✕
      </button>
    </div>
  )
}

export default ReplayBar
