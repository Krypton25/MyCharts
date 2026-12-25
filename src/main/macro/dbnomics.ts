import type { Pt } from './macroRequest'

// The mirror is not a source of this edition: the publishers (OECD, Eurostat) are read alone
export const dbnomics = async (provider: string, dataset: string, code: string): Promise<Pt[]> => {
  throw new Error(`${provider} ${dataset} ${code}: no mirror`)
}
export const mirrored = <T>(run: () => Promise<T>): [string, () => Promise<T>][] => {
  void run
  return []
}
