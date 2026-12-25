// Currencies the European Central Bank still publishes a reference rate for (main/providers/ecb.ts)
export const ECB_CURRENCIES: Record<string, string> = {
  EUR: 'Euro',
  USD: 'US dollar',
  JPY: 'Japanese yen',
  GBP: 'Pound sterling',
  CHF: 'Swiss franc',
  CAD: 'Canadian dollar',
  AUD: 'Australian dollar',
  NZD: 'New Zealand dollar',
  CNY: 'Chinese yuan',
  HKD: 'Hong Kong dollar',
  SGD: 'Singapore dollar',
  KRW: 'South Korean won',
  INR: 'Indian rupee',
  IDR: 'Indonesian rupiah',
  MYR: 'Malaysian ringgit',
  PHP: 'Philippine peso',
  THB: 'Thai baht',
  SEK: 'Swedish krona',
  NOK: 'Norwegian krone',
  DKK: 'Danish krone',
  ISK: 'Icelandic krona',
  PLN: 'Polish zloty',
  CZK: 'Czech koruna',
  HUF: 'Hungarian forint',
  RON: 'Romanian leu',
  TRY: 'Turkish lira',
  ILS: 'Israeli shekel',
  ZAR: 'South African rand',
  BRL: 'Brazilian real',
  MXN: 'Mexican peso'
}

// "EURUSD" -> ['EUR', 'USD']; null when a side is not in the list
export function ecbPair(symbol: string): [string, string] | null {
  const s = symbol.toUpperCase()
  const [base, quote] = [s.slice(0, 3), s.slice(3)]
  return base !== quote && base in ECB_CURRENCIES && quote in ECB_CURRENCIES ? [base, quote] : null
}
