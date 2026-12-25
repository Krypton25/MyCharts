import { useCallback, useState } from 'react'
import { createPortal } from 'react-dom'
import { t } from '../i18n'
import type { IndicatorsApi } from '../lib/useIndicatorManager'
import type { VolumeApi } from '../lib/useVolumeSettings'
import IndicatorsDialog from './IndicatorsDialog'

// Top bar button that opens the indicator manager
function IndicatorsButton({
  indicators,
  volume
}: {
  indicators: IndicatorsApi
  volume: VolumeApi
}): React.JSX.Element {
  const [open, setOpen] = useState(false)
  const close = useCallback(() => setOpen(false), [])
  return (
    <>
      <button
        className="ind-top-btn"
        title={t('indicatorsTip')}
        aria-label={t('indicators')}
        onClick={() => setOpen(true)}
      >
        <span className="ind-fx">ƒx</span>
        {/* the compact bar and the phone hide the ct-label texts */}
        <span className="ct-label">{t('indicators')}</span>
      </button>
      {/* on body: inside the top bar, the side pane, the tabs and the other charts of the grid stayed above the backdrop */}
      {open &&
        createPortal(
          <IndicatorsDialog indicators={indicators} volume={volume} onClose={close} />,
          document.body
        )}
    </>
  )
}

export default IndicatorsButton
