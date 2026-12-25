import type { FilterOp } from '../../../shared/screener'

// Names of the screener's comparisons, shared by the screener and the rule strategies
export const OP_LABEL: Record<FilterOp, string> = {
  '>': '>',
  '<': '<',
  crossUp: '↗ crosses',
  crossDown: '↘ crosses'
}
