// What the markers of an included script mean, shown while the mouse is over them. plotshape() and plotchar() have no
// tooltip of their own: the texts are kept here, by script then by title of the plot. In each: the name, what happened,
// how to read it. The titles are checked by tools/check-indicators.mjs.
export const MARK_TIPS: Record<string, Record<string, string>> = {
  'builtin:ns-ma-cloud': {
    'Open long':
      'Open long\nThe fast EMA crosses above the pivot EMA.\nConfirms a rise, always late. Unreliable in a sideways market.',
    'Open short':
      'Open short\nThe fast EMA crosses below the pivot EMA.\nConfirms a fall, always late. Unreliable in a sideways market.',
    'Close long':
      'Close long\nThe price closes back below the pivot EMA during a rise.\nThe rise may be ending. The price often comes back to touch the fast EMA first.',
    'Close short':
      'Close short\nThe price closes back above the pivot EMA during a fall.\nThe fall may be ending. The price often comes back to touch the fast EMA first.',
    'Cross up':
      'Cross up\nThe pivot EMA crosses above the slow SMA.\nThe medium trend turns up. Noisy on short timeframes.',
    'Cross down':
      'Cross down\nThe pivot EMA crosses below the slow SMA.\nThe medium trend turns down. Noisy on short timeframes.',
    Breakout:
      'Breakout\nA new high of many bars in a rise, closing above the resistance.\nThe rise goes on. One alone says little.',
    Breakdown:
      'Breakdown\nA new low of many bars in a fall, closing under the support.\nThe fall goes on. One alone says little.',
    'Breakout cluster':
      'Breakout, third of a group\nThree breakouts close together.\nThe rise insists: a little more telling than one alone.',
    'Breakdown cluster':
      'Breakdown, third of a group\nThree breakdowns close together.\nThe fall insists: a little more telling than one alone.',
    'Bullish divergence':
      'Bullish divergence\nThe price is still low in its range, the RSI already much higher in its own.\nThe fall loses force. A warning, not a signal to buy.',
    'Bearish divergence':
      'Bearish divergence\nThe price is still high in its range, the RSI already much lower in its own.\nThe rise loses force. A warning, not a signal to sell.',
    'Bullish divergence group':
      'Bullish divergence, group\nAt least the third one close together.\nThe fall loses force: a little more telling than one alone.',
    'Bearish divergence group':
      'Bearish divergence, group\nAt least the third one close together.\nThe rise loses force: a little more telling than one alone.',
    'Volume surge up':
      'Volume surge, rise\nMuch more volume than usual on a green candle, in a rise.\nEarly in the rise it often feeds the move. Late, it can be the exhaustion.',
    'Volume surge down':
      'Volume surge, fall\nMuch more volume than usual on a red candle, in a fall.\nEarly in the fall it often feeds the move. Late, it can be the exhaustion.',
    'Mature, above':
      'M: mature rise\nIt has lasted longer, or gone further, than the usual rise here.\nIt can still go on: not a signal to sell.',
    'Mature, below':
      'M: mature fall\nIt has lasted longer, or gone further, than the usual fall here.\nIt can still go on: not a signal to buy.',
    'Extended, above':
      'X: extended rise\nIt has lasted, or gone, far beyond the usual rise here.\nStrong, not a sign of its end: not a signal to sell.',
    'Extended, below':
      'X: extended fall\nIt has lasted, or gone, far beyond the usual fall here.\nStrong, not a sign of its end: not a signal to buy.'
  }
}

export const markTipsOf = (scriptId: string): Record<string, string> | undefined =>
  Object.hasOwn(MARK_TIPS, scriptId) ? MARK_TIPS[scriptId] : undefined
