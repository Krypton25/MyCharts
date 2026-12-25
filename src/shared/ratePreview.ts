// Small rate charts at the top of a region's tab (they used to be the "US Rates" tab of the Market overview)
export interface RatePreview {
  symbol: string
  providerId: string
  name: string
  about: string
  price?: true // a price (bond future, ETF): its move is shown in %, a yield's in basis points
}

export const macroPreview = (symbol: string, name: string, about: string): RatePreview => ({
  symbol,
  providerId: 'macro',
  name,
  about
})
