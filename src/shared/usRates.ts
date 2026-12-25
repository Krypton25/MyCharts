import { macroPreview as macro, type RatePreview } from './ratePreview'

// United States, top of the Macro panel: the publishers themselves, one value a day
export const US_PREVIEWS: RatePreview[] = [
  macro('USFFR', 'Fed funds', 'Effective federal funds rate (New York Fed), in %.'),
  macro(
    'US03M',
    '3-month bill',
    'Yield of the 3-month Treasury bill, in %: follows the Fed funds rate closely (US Treasury).'
  ),
  macro(
    'US02Y',
    '2-year yield',
    'Yield of the 2-year Treasury, in %: what the market expects of the Fed (US Treasury).'
  ),
  macro('US05Y', '5-year yield', 'Yield of the 5-year Treasury note, in % (US Treasury).'),
  macro(
    'US10Y',
    '10-year yield',
    'Yield of the 10-year Treasury note, in %: the reference for mortgages and valuations (US Treasury).'
  ),
  macro('US30Y', '30-year yield', 'Yield of the 30-year Treasury bond, in % (US Treasury).')
]
