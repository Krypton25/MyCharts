// Long jobs a person can stop (scan, optimization, patterns backtest): one at a time for each owner (a window, the
// browsers). A new one, or cancel(), makes the running one stop at its next step.
export interface Turns {
  start: (owner: string) => () => boolean // says whether the job started here has to stop
  cancel: (owner: string) => void
}
export function makeTurns(): Turns {
  const at = new Map<string, number>()
  const cancel = (owner: string): void => void at.set(owner, (at.get(owner) ?? 0) + 1)
  return {
    cancel,
    start: (owner) => {
      cancel(owner)
      const mine = at.get(owner)
      return () => at.get(owner) !== mine
    }
  }
}
