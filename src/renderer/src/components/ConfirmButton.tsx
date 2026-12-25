import { useEffect, useState } from 'react'
import { t } from '../i18n'

// Two-step button for an action that replaces or deletes something saved: the first click turns it into a red
// "Confirm", the second one runs the action. It goes back to its label after a few seconds or when the mouse leaves.
const ARMED_MS = 3000

interface Props {
  label: React.ReactNode
  title?: string
  armedLabel?: React.ReactNode
  armedTitle?: string
  className?: string
  disabled?: boolean
  onConfirm: () => void
}

function ConfirmButton({
  label,
  title,
  armedLabel = t('confirmOverwrite'),
  armedTitle = t('confirmOverwriteTip'),
  className = 'lm-btn',
  disabled,
  onConfirm
}: Props): React.JSX.Element {
  const [armed, setArmed] = useState(false)
  useEffect(() => {
    if (!armed) return
    const timer = window.setTimeout(() => setArmed(false), ARMED_MS)
    return () => window.clearTimeout(timer)
  }, [armed])
  return (
    <button
      type="button"
      className={className + (armed ? ' lm-confirm' : '')}
      title={armed ? armedTitle : title}
      disabled={disabled}
      onMouseLeave={() => setArmed(false)}
      onClick={(e) => {
        e.stopPropagation()
        if (!armed) return setArmed(true)
        setArmed(false)
        onConfirm()
      }}
    >
      {armed ? armedLabel : label}
    </button>
  )
}

// The × of a saved item
export const DeleteButton = ({ onConfirm }: { onConfirm: () => void }): React.JSX.Element => (
  <ConfirmButton
    label="×"
    title={t('lmDelete')}
    armedLabel={t('confirmYes')}
    armedTitle={t('confirmDeleteTip')}
    className="lm-x"
    onConfirm={onConfirm}
  />
)

export default ConfirmButton
