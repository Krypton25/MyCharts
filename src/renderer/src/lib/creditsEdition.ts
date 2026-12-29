import type { Credit, DataCredit } from './credits'

export const EDITION_CREDITS: Credit[] = []
export const EDITION_DATA_CREDITS: DataCredit[] = [
  {
    name: 'Binance',
    terms: 'market data, CC BY-NC-SA 4.0',
    url: 'https://github.com/binance/binance-spot-api-docs'
  },
  {
    name: 'Coin Metrics',
    terms: 'market caps and exchange flows, community data, CC BY-NC 4.0',
    url: 'https://coinmetrics.io/community-network-data/'
  },
  {
    name: 'IEX',
    terms:
      'Data provided for free by IEX. By accessing or using IEX Historical Data, you agree to the IEX Historical Data Terms of Use.',
    url: 'https://www.iex.io/legal/hist-data-terms'
  },
  {
    name: 'vibistic-iex-data',
    terms: 'daily bars of the past years, made from IEX Historical Data',
    url: 'https://github.com/vibistic-hq/vibistic-iex-data'
  },
  {
    name: 'The GDELT Project',
    terms: 'titles of the press, free use with this citation',
    url: 'https://www.gdeltproject.org/'
  }
]

export const DATA_NOTICES: string[] = [
  'No source endorses this app. Averages, crossed rates and weekly or monthly bars are calculated by the app.'
]
