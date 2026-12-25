import type { EduTabId } from './types'

// Glossary of the Trading Education panel. A place = tab, topic and card where the term is taught. The card names the
// term (links.ts finds where), and a pattern with a card for each direction has two places.
export type Place = readonly [tab: EduTabId, topic: string, card: string]
export interface Term {
  name: string
  text: string
  at: readonly Place[]
}

const term = (
  name: string,
  tab: EduTabId,
  topic: string,
  card: string | readonly string[],
  text: string
): Term => ({ name, text, at: [card].flat().map((id): Place => [tab, topic, id]) })

const TERMS = {
  // Market
  hh: term(
    'HH / HL',
    'market',
    'structure',
    'trend',
    'Higher high and higher low: the two swings that build an uptrend.'
  ),
  ll: term(
    'LL / LH',
    'market',
    'structure',
    'trend',
    'Lower low and lower high: the two swings that build a downtrend.'
  ),
  swing: term(
    'Swing',
    'market',
    'structure',
    'trend',
    'A turning point: a high with lower highs around it, or a low with higher lows around it.'
  ),
  bos: term(
    'BOS',
    'market',
    'structure',
    'bos',
    'Break of structure: price passes the last swing in the direction of the trend, which continues it.'
  ),
  choch: term(
    'CHoCH',
    'market',
    'structure',
    'bos',
    'Change of character: price breaks the last swing that held the trend. First warning of a change, not proof of it.'
  ),
  range: term(
    'Range',
    'market',
    'structure',
    'regimes',
    'A market that moves sideways between a floor and a ceiling.'
  ),
  regime: term(
    'Regime',
    'market',
    'structure',
    'regimes',
    'The state the market is in: trending or ranging, calm or volatile.'
  ),
  liquidity: term(
    'Liquidity',
    'market',
    'liquidity',
    'pools',
    'Orders available to trade against. Also used for the areas where many stop orders are expected.'
  ),
  buySide: term(
    'Buy-side liquidity',
    'market',
    'liquidity',
    'pools',
    'Buy orders resting above highs: stops of short sellers and buy stops of breakout traders.'
  ),
  sellSide: term(
    'Sell-side liquidity',
    'market',
    'liquidity',
    'pools',
    'Sell orders resting below lows: stops of buyers and sell stops of breakout traders.'
  ),
  sweep: term(
    'Liquidity sweep',
    'market',
    'liquidity',
    'sweep',
    'A push beyond an obvious high or low that triggers the orders resting there and then comes back.'
  ),
  support: term(
    'Support',
    'market',
    'levels',
    'zones',
    'An area below price where buying stopped a fall before.'
  ),
  resistance: term(
    'Resistance',
    'market',
    'levels',
    'zones',
    'An area above price where selling stopped a rise before.'
  ),
  flip: term(
    'Flip zone',
    'market',
    'levels',
    'flip',
    'A support that becomes resistance once broken, or the reverse.'
  ),
  retest: term(
    'Retest',
    'market',
    'levels',
    'flip',
    'A return to a level that was just broken, to check whether it now holds from the other side.'
  ),
  volatility: term(
    'Volatility',
    'market',
    'volatility',
    'compression',
    'How much price moves over a given time, whatever the direction.'
  ),
  mtf: term(
    'Multi-timeframe analysis',
    'market',
    'timeframes',
    'fractal',
    'Reading the same market on several timeframes, from the largest to the smallest.'
  ),
  openingRange: term(
    'Opening range',
    'market',
    'timeframes',
    'openingRange',
    'The high and the low of the first minutes of a session.'
  ),
  wyckoff: term(
    'Wyckoff method',
    'market',
    'wyckoff',
    'method',
    'A way to read trading ranges through price, volume and time, from the work of Richard Wyckoff (early 20th century).'
  ),
  spring: term(
    'Spring',
    'market',
    'wyckoff',
    'springSos',
    'A brief break below the support of an accumulation range that is bought back.'
  ),
  utad: term(
    'UTAD',
    'market',
    'wyckoff',
    'utadSow',
    'Upthrust after distribution: a late break above the resistance of a range that fails.'
  ),
  sos: term(
    'SOS / LPS',
    'market',
    'wyckoff',
    'springSos',
    'Sign of strength: a strong rally on volume. Last point of support: the quiet pullback that follows.'
  ),
  sow: term(
    'SOW / LPSY',
    'market',
    'wyckoff',
    'utadSow',
    'Sign of weakness: a strong decline on volume. Last point of supply: the weak rally that follows.'
  ),
  elliott: term(
    'Elliott waves',
    'market',
    'elliott',
    'elliottIdea',
    'A reading of markets in waves: five with the trend, then three against it, at every scale. The counts are subjective.'
  ),
  impulseWave: term(
    'Impulse wave',
    'market',
    'elliott',
    'elliottIdea',
    'Five waves in the direction of the trend, numbered 1 to 5. Three hard rules say when the count is wrong.'
  ),
  correctiveWave: term(
    'Corrective wave',
    'market',
    'elliott',
    'elliottCorrections',
    'The waves against the trend, named with letters: zigzag, flat, triangle or a combination of them.'
  ),
  absorption: term(
    'Absorption',
    'market',
    'wyckoff',
    'volume',
    'Heavy volume that no longer moves price: the other side takes every order.'
  ),
  marketMaker: term(
    'Market maker',
    'market',
    'mechanics',
    'providers',
    'A firm that quotes a price to buy and a price to sell for its own account, and lives mainly on the gap between them.'
  ),
  adverseSelection: term(
    'Adverse selection',
    'market',
    'mechanics',
    'income',
    'The risk of trading with someone who knows more: price moves against you right after the trade.'
  ),
  rebate: term(
    'Rebate',
    'market',
    'mechanics',
    'income',
    'A small sum that many exchanges pay per share to the order that was waiting in the book.'
  ),
  deltaHedging: term(
    'Delta hedging',
    'market',
    'mechanics',
    'deltaHedging',
    'Holding shares in proportion to the delta of an option, to cancel the effect of small price moves.'
  ),
  gamma: term(
    'Gamma',
    'options',
    'greeks',
    'gamma',
    'How much the delta of an option changes when the underlying moves by 1. Highest near the strike, just before the expiry.'
  ),
  gex: term(
    'GEX',
    'market',
    'mechanics',
    'gexMap',
    'Gamma exposure: an estimate of how much dealers must buy or sell to stay hedged when price moves.'
  ),
  pinning: term(
    'Pinning',
    'market',
    'mechanics',
    'pinning',
    'The tendency of some stocks to finish near a strike with many open options on expiry day.'
  ),
  gammaSqueeze: term(
    'Gamma squeeze',
    'market',
    'mechanics',
    'gammaSqueeze',
    'A rise fed by dealers who buy shares to hedge the calls they sold.'
  ),
  shortInterest: term(
    'Short interest',
    'market',
    'mechanics',
    'shortInterest',
    'The number of shares sold short and not bought back yet, often shown as a share of the float.'
  ),
  daysToCover: term(
    'Days to cover',
    'market',
    'mechanics',
    'shortInterest',
    'Shares sold short divided by the average daily volume.'
  ),
  float: term(
    'Float',
    'market',
    'mechanics',
    'shortInterest',
    'The shares of a company that can really be traded, without those of insiders and locked holders.'
  ),
  borrowFee: term(
    'Borrow fee',
    'market',
    'mechanics',
    'borrow',
    'The yearly rate paid to borrow shares in order to sell them short.'
  ),
  shortSqueeze: term(
    'Short squeeze',
    'market',
    'mechanics',
    'shortSqueeze',
    'A rise that forces short sellers to buy back, which pushes price higher.'
  ),
  revolvingDoor: term(
    'Revolving door',
    'market',
    'mechanics',
    'trustSources',
    'People moving between a regulator and the firms it watches: useful experience, and a possible conflict of interest.'
  ),
  // Price action
  ohlc: term(
    'OHLC',
    'priceAction',
    'candles',
    'anatomy',
    'Open, high, low and close: the four prices of a bar.'
  ),
  wick: term(
    'Wick',
    'priceAction',
    'candles',
    'anatomy',
    'The thin line of a candle: prices visited during the bar but left before the close.'
  ),
  engulfing: term(
    'Engulfing',
    'priceAction',
    'candles',
    ['bullEngulf', 'bearEngulf'],
    'A candle whose body covers the whole body of the one before, in the other direction.'
  ),
  pinBar: term(
    'Pin bar',
    'priceAction',
    'candles',
    'rejection',
    'A candle with a small body and one long wick: prices rejected on that side.'
  ),
  insideBar: term(
    'Inside bar',
    'priceAction',
    'candles',
    'insideBar',
    'A bar whose high and low stay within those of the bar before.'
  ),
  doji: term(
    'Doji',
    'priceAction',
    'candles',
    'doji',
    'A candle that closes about where it opened. Its variants: long-legged, dragonfly, gravestone.'
  ),
  dragonfly: term(
    'Dragonfly doji',
    'priceAction',
    'candles',
    'dragonfly',
    'A doji with one long lower wick and no upper one, like a T.'
  ),
  gravestone: term(
    'Gravestone doji',
    'priceAction',
    'candles',
    'gravestone',
    'A doji with one long upper wick and no lower one, like a T upside down.'
  ),
  longLegged: term(
    'Long-legged doji',
    'priceAction',
    'candles',
    'longLegged',
    'A doji with two very long wicks: a real fight, and no winner.'
  ),
  hammer: term(
    'Hammer',
    'priceAction',
    'candles',
    'hammer',
    'After a fall: a small body at the top of a long lower wick. Sellers pushed price down, buyers brought it back.'
  ),
  hangingMan: term(
    'Hanging man',
    'priceAction',
    'candles',
    'hangingMan',
    'The shape of a hammer after a rise: heavy selling shows up inside the bar for the first time.'
  ),
  shootingStar: term(
    'Shooting star',
    'priceAction',
    'candles',
    'shootingStar',
    'After a rise: a small body at the bottom of a long upper wick. Buyers pushed price up, sellers brought it back.'
  ),
  invHammer: term(
    'Inverted hammer',
    'priceAction',
    'candles',
    'invHammer',
    'The shape of a shooting star after a fall: a first attempt of buyers, mostly given back.'
  ),
  spinningTop: term(
    'Spinning top',
    'priceAction',
    'candles',
    'spinningTop',
    'A small body between two longer wicks: indecision.'
  ),
  marubozu: term(
    'Marubozu',
    'priceAction',
    'candles',
    'whiteMarubozu',
    'A long body with almost no wick: one side leads from the open to the close.'
  ),
  beltHold: term(
    'Belt hold',
    'priceAction',
    'candles',
    ['bullBelt', 'bearBelt'],
    'A long candle that opens at its extreme, away from the previous close, and goes against the trend.'
  ),
  harami: term(
    'Harami',
    'priceAction',
    'candles',
    ['bullHarami', 'bearHarami'],
    'A small body inside the long body of the previous candle, in the other direction: a pause.'
  ),
  haramiCross: term(
    'Harami cross',
    'priceAction',
    'candles',
    ['bullHaramiX', 'bearHaramiX'],
    'A harami whose second candle is a doji.'
  ),
  piercing: term(
    'Piercing line',
    'priceAction',
    'candles',
    'piercing',
    'After a fall: a rising candle that takes back more than half of the previous long body, but not all of it.'
  ),
  darkCloud: term(
    'Dark cloud cover',
    'priceAction',
    'candles',
    'darkCloud',
    'After a rise: a falling candle that erases more than half of the previous long body, but not all of it.'
  ),
  tweezers: term(
    'Tweezer bottom / tweezer top',
    'priceAction',
    'candles',
    ['tweezerBottom', 'tweezerTop'],
    'Two candles in a row with the same low (bottom) or the same high (top).'
  ),
  kicker: term(
    'Kicker',
    'priceAction',
    'candles',
    ['bullKicker', 'bearKicker'],
    'Two long opposite candles separated by a gap: the second one opens beyond the open of the first.'
  ),
  morningStar: term(
    'Morning star',
    'priceAction',
    'candles',
    'morningStar',
    'After a fall: a long falling candle, a small one, then a long rising one.'
  ),
  eveningStar: term(
    'Evening star',
    'priceAction',
    'candles',
    'eveningStar',
    'After a rise: a long rising candle, a small one, then a long falling one.'
  ),
  dojiStar: term(
    'Doji star',
    'priceAction',
    'candles',
    ['morningDoji', 'eveningDoji'],
    'A morning or an evening star whose middle candle is a doji.'
  ),
  abandonedBaby: term(
    'Abandoned baby',
    'priceAction',
    'candles',
    ['bullBaby', 'bearBaby'],
    'A star whose middle candle is a doji isolated by a gap on each side.'
  ),
  threeInside: term(
    'Three inside',
    'priceAction',
    'candles',
    ['insideUp', 'insideDown'],
    'A harami confirmed by a third candle, up or down.'
  ),
  threeOutside: term(
    'Three outside',
    'priceAction',
    'candles',
    ['outsideUp', 'outsideDown'],
    'An engulfing confirmed by a third candle, up or down.'
  ),
  soldiers: term(
    'Three white soldiers',
    'priceAction',
    'candles',
    'soldiers',
    'Three long rising candles in a row, each closing higher.'
  ),
  crows: term(
    'Three black crows',
    'priceAction',
    'candles',
    'crows',
    'Three long falling candles in a row, each closing lower.'
  ),
  threeMethods: term(
    'Three methods',
    'priceAction',
    'candles',
    'risingThree',
    'A long candle, three small ones held within its range, then a new long candle with the trend.'
  ),
  window: term(
    'Gap / window',
    'priceAction',
    'candles',
    'risingWindow',
    'A range of prices skipped between two bars.'
  ),
  tasuki: term(
    'Tasuki gap',
    'priceAction',
    'candles',
    'upTasuki',
    'A gap with the trend that the next opposite candle enters without closing it.'
  ),
  breakout: term(
    'Breakout',
    'priceAction',
    'breakouts',
    'quality',
    'A move out of a range or beyond a level, confirmed by a close.'
  ),
  neckline: term(
    'Neckline',
    'priceAction',
    'reversal',
    'doubleTop',
    'The level that completes a reversal pattern when price closes beyond it.'
  ),
  measuredMove: term(
    'Measured move',
    'priceAction',
    'reversal',
    'doubleTop',
    'A target found by copying the height of a pattern from its breakout point.'
  ),
  scallop: term(
    'Scallop',
    'priceAction',
    'continuation',
    'scallops',
    'A rounded dip shaped like a J: price ends higher than it began (ascending) or lower (descending).'
  ),
  invertedScallop: term(
    'Inverted scallop',
    'priceAction',
    'continuation',
    'invertedScallops',
    'A rounded top with unequal sides: a rise, then a smaller fall (ascending) or a larger one (descending).'
  ),
  flag: term(
    'Flag',
    'priceAction',
    'continuation',
    'flag',
    'A short, orderly pullback after a strong move, before a possible continuation.'
  ),
  prz: term(
    'PRZ',
    'priceAction',
    'harmonics',
    'family',
    'Potential reversal zone: where the last point of a harmonic pattern is expected.'
  ),
  fib: term(
    'Fibonacci ratios',
    'priceAction',
    'harmonics',
    'family',
    'Ratios such as 0.382, 0.618 or 1.618 used to measure pullbacks and extensions.'
  ),
  // Indicators
  ma: term(
    'Moving average',
    'indicators',
    'trend',
    'ma',
    'The average price of the last N bars. SMA weighs every bar the same, EMA and WMA give more weight to recent ones, RMA is a slower EMA.'
  ),
  adx: term(
    'ADX',
    'indicators',
    'trend',
    'adx',
    'Average directional index: strength of a trend from 0 to 100, without its direction.'
  ),
  rsi: term(
    'RSI',
    'indicators',
    'momentum',
    'rsi',
    'Relative strength index: compares average gains and losses over N bars, from 0 to 100.'
  ),
  macd: term(
    'MACD',
    'indicators',
    'momentum',
    'macd',
    'The gap between a fast and a slow EMA, with its own average as the signal line.'
  ),
  stochastic: term(
    'Stochastic',
    'indicators',
    'momentum',
    'stochastic',
    'Where the close sits within the high-low range of the last N bars, from 0 to 100.'
  ),
  atr: term(
    'ATR',
    'indicators',
    'volatility',
    'atr',
    'Average true range: the typical size of a bar, gaps included, in price units.'
  ),
  bb: term(
    'Bollinger Bands',
    'indicators',
    'volatility',
    'bands',
    'An average with a band above and below at a set number of standard deviations.'
  ),
  kc: term(
    'Keltner Channel',
    'indicators',
    'volatility',
    'bands',
    'An average with a band above and below at a multiple of the ATR.'
  ),
  obv: term(
    'OBV',
    'indicators',
    'volume',
    'obv',
    'On-balance volume: adds the volume of up bars and subtracts the volume of down bars.'
  ),
  vwap: term(
    'VWAP',
    'indicators',
    'volume',
    'vwap',
    'Volume-weighted average price since an anchor, usually the start of the session.'
  ),
  poc: term(
    'POC / Value area',
    'indicators',
    'volume',
    'profile',
    'The price with the most volume, and the zone around it that holds about 70% of the volume.'
  ),
  cmf: term(
    'CMF',
    'indicators',
    'volume',
    'cmf',
    'Chaikin money flow: whether closes land near the high or the low of their bars, weighted by volume.'
  ),
  hma: term(
    'Hull moving average',
    'indicators',
    'trend',
    'hull',
    'A mix of three weighted averages that stays smooth with less delay. It can run past price after a sharp turn.'
  ),
  bmsb: term(
    'Bull market support band (BMSB)',
    'indicators',
    'trend',
    'bmsb',
    'The zone between the 20-week SMA and the 21-week EMA, watched on Bitcoin to judge the long-term trend.'
  ),
  dmi: term(
    'DMI (+DI / −DI)',
    'indicators',
    'trend',
    'adx',
    'Directional movement index: two lines that compare the push of the rises with that of the falls. The ADX comes from their gap.'
  ),
  ichimoku: term(
    'Ichimoku cloud',
    'indicators',
    'trend',
    'ichimoku',
    'Five lines made from the middles of past ranges; two of them enclose a cloud drawn ahead of price.'
  ),
  supertrend: term(
    'Supertrend',
    'indicators',
    'trend',
    'supertrend',
    'A line a few ATR away from price that never moves back and changes side when a close crosses it.'
  ),
  chandelier: term(
    'Chandelier exit / chandelier stop',
    'indicators',
    'trend',
    'chandelier',
    'A trailing stop placed a few ATR below the highest price of the last bars, or above the lowest for a short.'
  ),
  sar: term(
    'Parabolic SAR',
    'indicators',
    'trend',
    'sar',
    'Stop and reverse: dots that follow a trend faster and faster, and change side when price touches them.'
  ),
  stochRsi: term(
    'Stochastic RSI',
    'indicators',
    'momentum',
    'stochRsi',
    'Where the RSI sits within its own range of the last bars, from 0 to 100.'
  ),
  williamsR: term(
    'Williams %R',
    'indicators',
    'momentum',
    'williamsR',
    'The distance between the close and the highest high of N bars, from 0 to −100: the raw Stochastic minus 100.'
  ),
  ultimate: term(
    'Ultimate oscillator',
    'indicators',
    'momentum',
    'ultimate',
    'The buying pressure over 7, 14 and 28 bars blended into one line from 0 to 100.'
  ),
  reverseRsi: term(
    'Reverse RSI',
    'indicators',
    'momentum',
    'reverseRsi',
    'The price the next bar must close at for the RSI to reach a given level.'
  ),
  roc: term(
    'Rate of change (ROC)',
    'indicators',
    'momentum',
    'roc',
    'The price change over N bars, in percent.'
  ),
  cci: term(
    'CCI',
    'indicators',
    'momentum',
    'cci',
    'Commodity channel index: the distance between price and its average, counted in usual deviations. It has no limits.'
  ),
  kst: term(
    'KST',
    'indicators',
    'momentum',
    'kst',
    'Know sure thing: four smoothed rates of change added up, the longest counting the most.'
  ),
  tdSequential: term(
    'TD Sequential',
    'indicators',
    'momentum',
    'tdSequential',
    'A count of closes on the same side of the close four bars earlier. 9 completes a setup, a sign of possible exhaustion.'
  ),
  hvp: term(
    'Historical volatility percentile (HVP)',
    'indicators',
    'volatility',
    'hvp',
    'The share of the past year that was calmer than now, in percent.'
  ),
  ttm: term(
    'TTM Squeeze',
    'indicators',
    'volatility',
    'ttm',
    'Dots that show when the Bollinger Bands are inside the Keltner Channel, with a histogram of momentum.'
  ),
  donchian: term(
    'Donchian channel',
    'indicators',
    'volatility',
    'donchian',
    'The highest high and the lowest low of the last N bars.'
  ),
  volumeProfile: term(
    'Volume profile',
    'indicators',
    'volume',
    'profile',
    'The volume traded at each price over a period, drawn sideways.'
  ),
  mfi: term(
    'MFI',
    'indicators',
    'volume',
    'mfi',
    'Money flow index: an RSI weighted by volume, from 0 to 100.'
  ),
  oimfi: term(
    'OIMFI',
    'indicators',
    'volume',
    'mfi',
    'The money flow index with open interest in place of volume, for futures and perpetuals. Versions differ.'
  ),
  divergence: term(
    'Divergence',
    'indicators',
    'divergences',
    'regular',
    'Price and an indicator stop agreeing: one makes a new extreme, the other does not.'
  ),
  lagging: term(
    'Leading / lagging',
    'indicators',
    'combining',
    'leading',
    'A lagging tool confirms a move already under way; a leading one tries to warn earlier and is wrong more often.'
  ),
  // Strategy
  confluence: term(
    'Confluence',
    'strategy',
    'setup',
    'confluence',
    'Several independent reasons that point to the same trade.'
  ),
  setup: term(
    'Setup',
    'strategy',
    'setup',
    'anatomy',
    'The conditions that make a trade worth waiting for.'
  ),
  trigger: term(
    'Trigger',
    'strategy',
    'setup',
    'anatomy',
    'The precise event that opens the trade.'
  ),
  invalidation: term(
    'Invalidation',
    'strategy',
    'setup',
    'anatomy',
    'The price at which the idea of the trade is proved wrong.'
  ),
  edge: term(
    'Edge',
    'strategy',
    'metrics',
    'expectancy',
    'A positive average result over many trades, after costs.'
  ),
  expectancy: term(
    'Expectancy',
    'strategy',
    'metrics',
    'expectancy',
    'Average result per trade: win rate × average win − loss rate × average loss.'
  ),
  profitFactor: term(
    'Profit factor',
    'strategy',
    'metrics',
    'others',
    'Sum of the gains divided by the sum of the losses. Above 1 = profitable.'
  ),
  sharpe: term(
    'Sharpe ratio',
    'strategy',
    'metrics',
    'others',
    'Average return above the risk-free rate, divided by how much returns vary.'
  ),
  backtest: term(
    'Backtest',
    'strategy',
    'backtest',
    'what',
    'Applying fixed rules to past data to see how they would have done.'
  ),
  oos: term(
    'Out-of-sample',
    'strategy',
    'backtest',
    'inOut',
    'Data kept aside while a strategy is tuned, used once to check it.'
  ),
  overfitting: term(
    'Overfitting',
    'strategy',
    'robustness',
    'curve',
    'Rules tuned so closely to past data that they learn its noise and fail on new data.'
  ),
  // Risk
  rMultiple: term(
    'R / R-multiple',
    'risk',
    'reward',
    'r',
    'R is the amount risked on a trade. A gain of twice that amount is +2R.'
  ),
  breakeven: term(
    'Breakeven win rate',
    'risk',
    'reward',
    'breakeven',
    'The win rate at which gains and losses cancel out: 1 ÷ (1 + reward/risk).'
  ),
  fixedFractional: term(
    'Fixed fractional',
    'risk',
    'sizing',
    'fractional',
    'Risking the same percentage of the current capital on every trade.'
  ),
  exposure: term(
    'Exposure',
    'risk',
    'portfolio',
    'correlation',
    'The total value of the positions held, compared with the capital.'
  ),
  correlation: term(
    'Correlation',
    'risk',
    'portfolio',
    'correlation',
    'How closely two assets move together, from −1 (opposite) to +1 (identical).'
  ),
  leverage: term(
    'Leverage',
    'risk',
    'leverage',
    'margin',
    'Position value divided by the capital behind it.'
  ),
  margin: term(
    'Margin',
    'risk',
    'leverage',
    'margin',
    'The deposit that backs a leveraged position.'
  ),
  liquidation: term(
    'Liquidation',
    'risk',
    'leverage',
    'liquidation',
    'The forced close of a position whose margin no longer covers its losses.'
  ),
  drawdown: term(
    'Drawdown',
    'risk',
    'drawdown',
    'maximum',
    'The fall of the capital from its highest point, in percent.'
  ),
  ruin: term(
    'Risk of ruin',
    'risk',
    'ruin',
    'ruin',
    'The probability of losing so much that trading cannot go on.'
  ),
  // Execution
  marketOrder: term(
    'Market order',
    'execution',
    'orders',
    'types',
    'Executes at once at the best price available: speed is certain, price is not.'
  ),
  limitOrder: term(
    'Limit order',
    'execution',
    'orders',
    'types',
    'Executes at the chosen price or better: price is certain, execution is not.'
  ),
  stopOrder: term(
    'Stop order',
    'execution',
    'orders',
    'types',
    'Sleeps until a price is reached, then becomes a market order.'
  ),
  trailing: term(
    'Trailing stop',
    'execution',
    'management',
    'trailing',
    'A stop that follows price in the direction of the trade and never moves back.'
  ),
  scaling: term(
    'Scaling in / scaling out',
    'execution',
    'entries',
    'scaling',
    'Opening or closing a position in several parts.'
  ),
  spread: term(
    'Spread',
    'execution',
    'costs',
    'spread',
    'The gap between the best buying price (ask) and the best selling price (bid).'
  ),
  slippage: term(
    'Slippage',
    'execution',
    'costs',
    'spread',
    'The gap between the price expected and the price obtained.'
  ),
  // Options
  callOption: term(
    'Call',
    'options',
    'basics',
    'contract',
    'An option that gives the right to buy the underlying at the strike until the expiry.'
  ),
  putOption: term(
    'Put',
    'options',
    'basics',
    'contract',
    'An option that gives the right to sell the underlying at the strike until the expiry.'
  ),
  strike: term(
    'Strike',
    'options',
    'basics',
    'contract',
    'The fixed price at which an option lets its holder buy or sell.'
  ),
  premium: term(
    'Premium',
    'options',
    'basics',
    'contract',
    'The price of an option, quoted per share: multiply by 100 for a standard US contract.'
  ),
  expiry: term(
    'Expiry',
    'options',
    'basics',
    'styles',
    'The last day of an option. After it, the contract no longer exists.'
  ),
  exercise: term(
    'Exercise',
    'options',
    'basics',
    'assignment',
    'Using the right of an option: buying (call) or selling (put) at the strike.'
  ),
  assignment: term(
    'Assignment',
    'options',
    'basics',
    'assignment',
    'Being designated, as the seller of an option, to fulfil its obligation after an exercise.'
  ),
  intrinsicValue: term(
    'Intrinsic value',
    'options',
    'basics',
    'premiumParts',
    'What an option would be worth if it expired now: the distance between price and strike when it is in the money, else zero.'
  ),
  timeValue: term(
    'Time value',
    'options',
    'basics',
    'premiumParts',
    'The part of the premium above the intrinsic value. It melts to zero by the expiry.'
  ),
  moneyness: term(
    'Moneyness (ITM / ATM / OTM)',
    'options',
    'basics',
    'moneyness',
    'Where the price is compared with the strike: in, at or out of the money.'
  ),
  impliedVolatility: term(
    'Implied volatility (IV)',
    'options',
    'volatility',
    'impliedHistorical',
    'The yearly volatility that makes a pricing model give the premium seen on the market.'
  ),
  historicalVolatility: term(
    'Historical volatility',
    'options',
    'volatility',
    'impliedHistorical',
    'How much price really moved over a past period, as a yearly percentage. Also called realized volatility.'
  ),
  expectedMove: term(
    'Expected move',
    'options',
    'volatility',
    'expectedMove',
    'The usual size of the move that options price in until an expiry, up or down.'
  ),
  ivRank: term(
    'IV rank / IV percentile',
    'options',
    'volatility',
    'ivRank',
    'Where the current implied volatility stands within its past year: between the extremes (rank) or among the days (percentile).'
  ),
  ivCrush: term(
    'Volatility crush',
    'options',
    'volatility',
    'crush',
    'The sudden drop of implied volatility once an awaited event has passed.'
  ),
  skew: term(
    'Skew / smile',
    'options',
    'volatility',
    'skew',
    'The differences in implied volatility between the strikes of one expiry.'
  ),
  ivTerm: term(
    'Term structure (volatility)',
    'options',
    'volatility',
    'termStructure',
    'Implied volatility at the money lined up by expiry. Inverted = the near ones are the highest.'
  ),
  delta: term(
    'Delta',
    'options',
    'greeks',
    'delta',
    'How much an option moves when the underlying moves by 1: 0 to 1 for a call, −1 to 0 for a put.'
  ),
  theta: term(
    'Theta',
    'options',
    'greeks',
    'theta',
    'What an option loses in one day if nothing else changes.'
  ),
  vega: term(
    'Vega',
    'options',
    'greeks',
    'vega',
    'How much an option moves when implied volatility changes by one point.'
  ),
  rho: term(
    'Rho',
    'options',
    'greeks',
    'rho',
    'How much an option moves when the interest rate changes by one point.'
  ),
  vanna: term(
    'Vanna',
    'options',
    'greeks',
    'vanna',
    'How much the delta changes when implied volatility moves by one point.'
  ),
  charm: term(
    'Charm',
    'options',
    'greeks',
    'charm',
    'How much the delta changes in one day, also called delta decay.'
  ),
  blackScholes: term(
    'Black-Scholes model',
    'options',
    'pricing',
    'blackScholes',
    'The reference formula (1973) for the price of a European option, from the price, the strike, the time, the rate and the volatility.'
  ),
  putCallParity: term(
    'Put-call parity',
    'options',
    'pricing',
    'parity',
    'The fixed link between a call and a put of the same strike and expiry: call − put = price − discounted strike.'
  ),
  coveredCall: term(
    'Covered call',
    'options',
    'strategies',
    'coveredCall',
    'Shares held with a call sold against them: a premium received, a gain capped at the strike.'
  ),
  protectivePut: term(
    'Protective put',
    'options',
    'strategies',
    'protectivePut',
    'Shares held with a put bought as insurance against a fall.'
  ),
  verticalSpread: term(
    'Vertical spread',
    'options',
    'strategies',
    'verticals',
    'One option bought and one sold, same type and expiry, different strikes: gain and loss are limited.'
  ),
  straddle: term(
    'Straddle / strangle',
    'options',
    'strategies',
    'straddle',
    'A call and a put bought together, at one strike (straddle) or two (strangle): a bet on a large move.'
  ),
  ironCondor: term(
    'Iron condor',
    'options',
    'strategies',
    'ironCondor',
    'A put credit spread and a call credit spread sold around the price: a bet on a range.'
  ),
  calendarSpread: term(
    'Calendar spread',
    'options',
    'strategies',
    'calendar',
    'A near option sold and a later one bought at the same strike.'
  ),
  openInterest: term(
    'Open interest',
    'options',
    'positioning',
    'openInterest',
    'The number of contracts that exist: opened and not yet closed, exercised or expired.'
  ),
  putCallRatio: term(
    'Put/call ratio',
    'options',
    'positioning',
    'putCallRatio',
    'The number of puts divided by the number of calls, by open interest or by volume.'
  ),
  maxPain: term(
    'Max pain',
    'options',
    'positioning',
    'maxPain',
    'The closing price at which the options of an expiry would pay the least to their holders.'
  ),
  // Psychology
  fomo: term(
    'FOMO',
    'psychology',
    'emotions',
    'cycle',
    'Fear of missing out: entering late because the move is already running.'
  ),
  revenge: term(
    'Revenge trading',
    'psychology',
    'emotions',
    'revenge',
    'Trading right after a loss to win it back, often with more size and less reason.'
  ),
  disposition: term(
    'Disposition effect',
    'psychology',
    'biases',
    'disposition',
    'The tendency to sell winners too early and hold losers too long.'
  ),
  confirmation: term(
    'Confirmation bias',
    'psychology',
    'biases',
    'list',
    'Looking only for facts that support what is already believed.'
  ),
  overtrading: term(
    'Overtrading',
    'psychology',
    'habits',
    'overtrading',
    'Taking more trades than the plan allows, from boredom, excitement or frustration.'
  ),
  journal: term(
    'Trading journal',
    'psychology',
    'habits',
    'journal',
    'A record of each trade: the reason, the plan, what was done and the result.'
  ),
  // Macro
  policyRate: term(
    'Policy rate',
    'macro',
    'policy',
    'rates',
    'The short-term interest rate set or targeted by a central bank.'
  ),
  cpi: term(
    'CPI / PCE',
    'macro',
    'inflation',
    'inflation',
    'Two measures of consumer price inflation. The Federal Reserve defines its 2% goal on PCE.'
  ),
  gdp: term(
    'GDP',
    'macro',
    'inflation',
    'indicators',
    'Gross domestic product: the value of the goods and services an economy produces.'
  ),
  qt: term(
    'QE / QT',
    'macro',
    'liquidity',
    'balance',
    'Quantitative easing: a central bank buys bonds and its balance sheet grows. Tightening is the reverse.'
  ),
  m2: term(
    'M2',
    'macro',
    'liquidity',
    'money',
    'A broad measure of money: cash, deposits and other money that can be spent quickly.'
  ),
  yield: term(
    'Yield',
    'macro',
    'bonds',
    'yield',
    'The annual return of a bond bought at its current price. It falls when the price rises.'
  ),
  yieldCurve: term(
    'Yield curve',
    'macro',
    'bonds',
    'curve',
    'Yields of the same issuer lined up by maturity. Inverted = short yields above long ones.'
  ),
  realYield: term(
    'Real yield',
    'macro',
    'bonds',
    'real',
    'A yield after inflation: about the nominal yield minus expected inflation.'
  ),
  dxy: term(
    'DXY',
    'macro',
    'bonds',
    'dxy',
    'An index of the US dollar against six currencies, more than half of it the euro.'
  ),
  riskOn: term(
    'Risk-on / risk-off',
    'macro',
    'regimes',
    'riskOnOff',
    'Periods when investors seek risky assets, or leave them for safer ones.'
  ),
  stagflation: term(
    'Stagflation',
    'macro',
    'regimes',
    'grid',
    'Weak growth together with high inflation.'
  )
} satisfies Record<string, Term>

export type TermId = keyof typeof TERMS
export const GLOSSARY: Record<TermId, Term> = TERMS
export const TERM_IDS = (Object.keys(TERMS) as TermId[]).sort((a, b) =>
  GLOSSARY[a].name.localeCompare(GLOSSARY[b].name)
)
