// Symbols of Hyperliquid, a blockchain exchange of perpetual contracts: a coin alone ("BTC"), and "NVDA:XYZ" for the
// contracts on stocks, indices, metals and currencies of its market "xyz" (written xyz:NVDA there). The ticker comes
// first here, like everywhere in the app.
export const HYPERLIQUID = 'hyperliquid'
const MARKET = ':XYZ'

export const tradfiBase = (symbol: string): string | null =>
  symbol.toUpperCase().endsWith(MARKET) ? symbol.slice(0, -MARKET.length).toUpperCase() : null
export const tradfiSymbol = (base: string): string => base.toUpperCase() + MARKET

// Those that are not a listed company or fund: found by name, and without a company logo
export const TRADFI_NAMES: Record<string, string> = {
  SP500: 'S&P 500 index',
  XYZ100: 'US 100 index',
  JP225: 'Japan 225 index',
  KR200: 'Korea 200 index',
  NIFTY: 'Nifty 50 index',
  IBOV: 'Ibovespa index',
  DXY: 'US dollar index',
  VIX: 'Volatility index',
  VOL: 'Volatility',
  EUR: 'Euro / US dollar',
  GBP: 'British pound / US dollar',
  JPY: 'US dollar / Japanese yen',
  KRW: 'US dollar / Korean won',
  GOLD: 'Gold',
  SILVER: 'Silver',
  PLATINUM: 'Platinum',
  PALLADIUM: 'Palladium',
  COPPER: 'Copper',
  ALUMINIUM: 'Aluminium',
  URANIUM: 'Uranium',
  CL: 'WTI crude oil',
  BRENTOIL: 'Brent crude oil',
  NATGAS: 'US natural gas',
  TTF: 'European natural gas',
  CORN: 'Corn',
  WHEAT: 'Wheat',
  HO: 'Heating oil',
  DRAM: 'Memory chips',
  H100: 'GPU rental'
}
