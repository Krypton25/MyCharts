// FRED is not a source of this edition: its series come from their original publishers (macro.ts, macroSources.ts),
// which are tried first in every edition. Here there is nothing behind them.

export type FredPt = { t: number; v: number }

export const fredSeries = async (id: string): Promise<FredPt[]> => {
  throw new Error(`${id}: the publisher did not answer`)
}

export const testFredKey = async (): Promise<{ ok: boolean; message: string }> => ({
  ok: false,
  message: 'Not used by this app.'
})
