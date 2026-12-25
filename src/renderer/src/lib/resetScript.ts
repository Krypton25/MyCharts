import { t } from '../i18n'
import { askConfirm } from '../components/ConfirmHost'

// Resetting an included script erases the user's version for good: the warning says so and offers to stop
export const confirmResetScript = (): Promise<boolean> =>
  askConfirm(t('indResetWarn'), { yes: t('indResetCode') })
