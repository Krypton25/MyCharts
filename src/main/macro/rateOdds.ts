import type { CentralBankId, RateOutcome } from '../../shared/rateWatch'

export interface OddsOfMeeting {
  time: number
  odds: RateOutcome[]
}

// No permitted source gives the odds of a decision: the tile shows the dates and the path of the curve
export const ODDS_CREDIT = ''
export const rateOdds = async (bank: CentralBankId): Promise<OddsOfMeeting[] | null> => {
  void bank
  return null
}
