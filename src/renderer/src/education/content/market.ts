import type { EduTab } from '../types'
import { elliott } from './elliott'
import { mechanics } from './mechanics'

export const market: EduTab = {
  id: 'market',
  title: 'Market',
  main: true,
  topics: [
    {
      id: 'structure',
      title: 'Market structure',
      concepts: [
        {
          id: 'trend',
          title: 'Uptrend and downtrend',
          difficulty: 'Beginner',
          definition:
            'An uptrend makes higher highs (HH) and higher lows (HL). A downtrend makes lower lows (LL) and lower highs (LH).',
          figures: ['StructureUpDown'],
          points: [
            'Mark the swings first, then name the trend: the sequence decides, not the color of the last candle.',
            'In an uptrend, the last higher low matters most: while it holds, the structure is intact.'
          ],
          depth: [
            'Pick one swing size and keep it. With tiny swings every wiggle looks like a new trend; with huge ones the change is seen late.',
            'Swings are confirmed a few bars after they form. A backtest that knows them at once is cheating.'
          ],
          takeaway:
            'Two rising highs and two rising lows make an uptrend. One rising candle does not.',
          mistake:
            'Calling a trend change at every pullback. A pullback that keeps the last higher low is part of the trend.',
          terms: ['hh', 'll', 'swing']
        },
        {
          id: 'regimes',
          title: 'Trend, range or regime change',
          difficulty: 'Beginner',
          definition:
            'A trend travels, a range goes back and forth between two zones, and a regime change is the passage from one state to the other.',
          figures: ['Regimes'],
          points: [
            'Trend: pullbacks are the usual place to join.',
            'Range: the edges offer trades, the middle offers noise.',
            'Regime change: the first swing against the trend is not enough; wait for a failed attempt to resume it.'
          ],
          takeaway:
            'Name the regime before choosing a tool: most tools work in one regime and fail in the other.',
          mistake: 'Trading the middle of a range as if it were a trend.',
          terms: ['range', 'regime']
        },
        {
          id: 'bos',
          title: 'BOS and CHoCH',
          difficulty: 'Intermediate',
          definition:
            'A break of structure (BOS) passes the last swing in the direction of the trend. A change of character (CHoCH) breaks the last swing that protected it.',
          figures: ['BosChoch'],
          points: [
            'BOS up: a close above the last high. The trend continues.',
            'CHoCH down: a close below the last higher low. The trend is in doubt.',
            'After a CHoCH, a lower high followed by a new low confirms the change.'
          ],
          depth: [
            'A CHoCH on a small timeframe is often only the pullback of a larger one. Give it weight when it happens at a higher-timeframe zone.',
            'Decide beforehand whether a wick or a close counts as a break, and apply it every time.'
          ],
          takeaway: 'BOS = continuation. CHoCH = warning, to be confirmed.',
          mistake: 'Reversing a position on the first CHoCH while the larger trend is untouched.',
          terms: ['bos', 'choch']
        },
        {
          id: 'falseBreak',
          title: 'False break',
          difficulty: 'Intermediate',
          definition:
            'Price leaves a range or passes a level, finds no follow-through and closes back inside.',
          figures: ['FalseBreak'],
          points: [
            'What matters is where the bar closes, then what the next bars do.',
            'A failed break often sends price toward the other side of the range: those who bought the break must sell.'
          ],
          takeaway: 'A break is a question. The close and the follow-through are the answer.',
          mistake: 'Buying the first tick above a level, with no close and no plan for a failure.',
          terms: ['breakout', 'sweep']
        },
        {
          id: 'context',
          title: 'Context decides the signal',
          difficulty: 'Intermediate',
          definition:
            'The same signal can mean opposite things in two regimes. Read the structure first, the signal second.',
          table: {
            head: ['Signal', 'In an uptrend', 'In a range'],
            rows: [
              ['RSI at 70', 'Strong momentum, may last', 'Near the top, a turn is plausible'],
              [
                'Pullback to an average',
                'Possible entry with the trend',
                'Little meaning, the average is flat'
              ],
              ['New high', 'Continuation', 'Possible false break'],
              [
                'Falling volume',
                'Normal during a pullback',
                'Normal, a breakout needs it to return'
              ]
            ]
          },
          takeaway: 'Ask "in which market?" before asking "what does the signal say?".',
          mistake: 'Shorting an uptrend only because an oscillator reads "overbought".',
          terms: ['rsi', 'regime']
        }
      ]
    },
    {
      id: 'liquidity',
      title: 'Liquidity',
      concepts: [
        {
          id: 'pools',
          title: 'Buy-side and sell-side liquidity',
          difficulty: 'Intermediate',
          definition:
            'Many stop orders rest beyond obvious highs and lows. Buy-side liquidity is the buy orders above highs, sell-side liquidity the sell orders below lows.',
          figures: ['LiquidityPools'],
          points: [
            'Equal highs and equal lows are the clearest pools: many traders see the same level and put their stops behind it.',
            'A pool attracts attention, it does not promise that price will go there.'
          ],
          depth: [
            'A large participant needs the other side of the trade: a cluster of sell stops provides sellers to whoever wants to buy a lot.',
            'On a chart these pools are deduced, not seen. The real orders are private, except those shown in an order book, which can be cancelled.'
          ],
          takeaway: 'An obvious level is also an obvious place for stops.',
          mistake: 'Putting a stop exactly on the equal lows, where everyone else put theirs.',
          terms: ['liquidity', 'buySide', 'sellSide']
        },
        {
          id: 'sweep',
          title: 'Sweep then reversal',
          difficulty: 'Intermediate',
          definition:
            'A liquidity sweep is a quick push beyond a high or a low that triggers the resting orders, followed by a return.',
          figures: ['SweepReversal'],
          steps: [
            'Price passes the level, usually with a wick.',
            'It closes back on the other side.',
            'The structure then breaks in the new direction. Without this step there is only a wick.'
          ],
          takeaway:
            'The sweep is the setup; the break of structure that follows is the confirmation.',
          mistake: 'Seeing a sweep in every wick. It needs a level that was visible beforehand.',
          terms: ['sweep', 'bos']
        },
        {
          id: 'breakoutVsSweep',
          title: 'Breakout or sweep?',
          difficulty: 'Advanced',
          definition:
            'Both start the same way: price passes a level. A breakout closes beyond it and holds; a sweep closes back.',
          figures: ['BreakoutVsSweep'],
          table: {
            head: ['Clue', 'Breakout', 'Sweep'],
            rows: [
              ['Close', 'Beyond the level', 'Back inside'],
              ['Next bars', 'Hold or retest it', 'Move away, inside'],
              ['Volume', 'Rises and stays', 'One spike'],
              ['Before', 'Tight price under the level', 'A fast run into it']
            ]
          },
          depth: [
            'None of these clues is certain alone. Define which ones you require, then measure how often they are right on your market.'
          ],
          takeaway: 'Until the bar closes, nobody knows which of the two it is.',
          terms: ['breakout', 'sweep', 'retest']
        }
      ]
    },
    {
      id: 'levels',
      title: 'Support & resistance',
      concepts: [
        {
          id: 'zones',
          title: 'Zones, not lines',
          difficulty: 'Beginner',
          definition:
            'Support is an area where buying stopped a fall before; resistance is an area where selling stopped a rise. Both have a thickness.',
          figures: ['ZoneVsLine'],
          points: [
            'Draw the zone around the wicks and the closes of the reactions.',
            'Judge it by the size of the moves that left it, not only by the number of touches.'
          ],
          takeaway: 'Think in areas: prices do not turn to the cent.',
          mistake: 'Declaring a support broken because one wick went a little lower.',
          terms: ['support', 'resistance']
        },
        {
          id: 'flip',
          title: 'Flip zone and retest',
          difficulty: 'Beginner',
          definition:
            'Once clearly broken, a support often acts as resistance on the way back, and a resistance as support.',
          figures: ['FlipZone'],
          points: [
            'Buyers trapped above the broken support may sell when price returns to their entry.',
            'The retest gives a precise place to be wrong: back on the other side of the zone.'
          ],
          depth: [
            'Strong moves often leave without any retest. Waiting for one improves the price but misses some trades.'
          ],
          takeaway: 'Broken, retested and held: the zone has changed sides.',
          mistake: 'Entering on the touch of the retest without any sign that it holds.',
          terms: ['flip', 'retest']
        },
        {
          id: 'dynamic',
          title: 'Dynamic support and resistance',
          difficulty: 'Intermediate',
          definition:
            'A trend line, a moving average or a VWAP can support or cap price while it moves with it.',
          figures: ['DynamicSr'],
          points: [
            'Useful in a trend, where horizontal levels are left behind.',
            'Treat it as an area too: price often passes a moving average slightly before turning.'
          ],
          takeaway: 'It works while the trend lasts. In a range, price crosses it constantly.',
          mistake: 'Trying lengths until one average fits the past perfectly.',
          terms: ['ma', 'vwap']
        },
        {
          id: 'multiple',
          title: 'Ranking several zones',
          difficulty: 'Intermediate',
          definition:
            'A chart holds many levels. Keep the few that caused large reactions or that show on a higher timeframe.',
          figures: ['MultipleZones'],
          points: [
            'Major zones: turning points of the higher timeframe. They set targets and context.',
            'Minor zones: pauses in between. They help manage the trade.'
          ],
          depth: [
            'A zone tested again and again may weaken: each visit uses some of the orders waiting there.'
          ],
          takeaway: 'If everything is a level, nothing is. Keep three or four.',
          mistake: 'Buying just below a major resistance, with no room for a target.',
          terms: ['support', 'resistance']
        }
      ]
    },
    {
      id: 'volatility',
      title: 'Volatility',
      concepts: [
        {
          id: 'compression',
          title: 'Compression before expansion',
          difficulty: 'Beginner',
          definition:
            'Volatility is how much price moves over a given time. It goes from calm to agitated and back: swings that shrink show a balance that will end at some point.',
          figures: ['Compression'],
          points: [
            'Compression says that a larger move is likely to come, not when and not in which direction.',
            'A tight range gives a close stop, so a better reward for the same risk.'
          ],
          takeaway: 'Compression = get ready. The exit decides the side.',
          mistake: 'Guessing the direction inside the compression and being stopped by the noise.',
          terms: ['volatility', 'breakout']
        },
        {
          id: 'gauges',
          title: 'Measuring it: ATR and band width',
          difficulty: 'Intermediate',
          definition:
            'ATR measures the average size of the bars. Bollinger Band width measures how spread out the closes are around their average.',
          figures: ['VolatilityGauges'],
          points: [
            'Both fall in a contraction and rise in an expansion.',
            'Neither one shows direction: a crash and a rally both push them up.'
          ],
          formula: {
            rule: 'BB width = (upper band − lower band) ÷ middle band',
            example: 'Upper 104, lower 96, middle 100: width = 8 ÷ 100 = 8%.',
            where: [
              ['middle band', 'a moving average, often of 20 closes'],
              [
                'upper, lower band',
                'the middle plus and minus a number of standard deviations, often 2'
              ]
            ]
          },
          takeaway:
            'Compare a reading with its own past on the same market, not with a fixed number.',
          terms: ['atr', 'bb']
        },
        {
          id: 'volRegimes',
          title: 'Adapting to the volatility regime',
          difficulty: 'Advanced',
          definition:
            'Volatility clusters: calm days tend to follow calm days, and wild days wild days. The current regime should set distances and size.',
          table: {
            head: ['Regime', 'Typical behavior', 'Adjustment'],
            rows: [
              [
                'Low',
                'Small bars, slow drift or tight range',
                'Closer stops, modest targets, watch for a breakout'
              ],
              ['Rising', 'Large bars, levels break', 'Wider stops, smaller size'],
              ['High', 'Wide swings both ways', 'Much smaller size, or no trade'],
              ['Falling', 'Swings shrink after a shock', 'Ranges form, breakouts fail more often']
            ]
          },
          takeaway:
            'When bars double in size, the stop doubles and the size is cut in half: the money at risk stays the same.',
          mistake: 'Keeping the same stop distance in calm and in stormy markets.',
          terms: ['regime', 'atr']
        }
      ]
    },
    {
      id: 'timeframes',
      title: 'Timeframes & sessions',
      concepts: [
        {
          id: 'fractal',
          title: 'Same market, several timeframes',
          difficulty: 'Beginner',
          definition:
            'Multi-timeframe analysis reads one market at several scales: a pullback on a large timeframe is a complete trend on a small one, and both readings are right.',
          figures: ['SameStructure'],
          takeaway: 'Always say which timeframe a trend belongs to.',
          mistake: 'Moving to a larger timeframe to justify keeping a losing trade.',
          terms: ['mtf']
        },
        {
          id: 'topDown',
          title: 'Top-down analysis',
          difficulty: 'Beginner',
          definition:
            'Start from the large timeframe for context, go down for the setup, and lower still for the entry.',
          figures: ['TopDown'],
          points: [
            'Keep a factor of about 4 to 6 between timeframes: daily, 4h, 1h, or 4h, 1h, 15m.',
            'Three timeframes are enough. More add contradictions, not information.'
          ],
          takeaway: 'The large timeframe says what to look for, the small one says when.',
          terms: ['mtf']
        },
        {
          id: 'alignment',
          title: 'Alignment',
          difficulty: 'Intermediate',
          definition: 'Timeframes are aligned when their structures point the same way.',
          table: {
            head: ['Large', 'Small', 'Reading'],
            rows: [
              ['Up', 'Up', 'Aligned: look for longs'],
              ['Up', 'Down', 'Pullback: wait for the small one to turn up'],
              ['Range', 'Up', 'Room only up to the top of the range'],
              ['Down', 'Up', 'Rebound: counter-trend, less room']
            ]
          },
          takeaway:
            'The best entries often come when the small timeframe turns back in the direction of the large one.',
          mistake: 'Waiting for every timeframe to agree: by then the move is often well advanced.',
          terms: ['mtf', 'confluence']
        },
        {
          id: 'sessions',
          title: 'Trading sessions',
          difficulty: 'Intermediate',
          definition:
            'Currencies trade around the clock on weekdays, but activity follows the business hours of Asia, London and New York.',
          figures: ['Sessions'],
          points: [
            'Hours shown in UTC, in winter. London and New York come one hour earlier in summer; Tokyo does not change its clocks.',
            'The London and New York overlap is usually the most active part of the day for currencies.',
            'US stocks trade from 9:30 to 16:00 New York time. Crypto never closes, but its volume follows these hours too.'
          ],
          takeaway: 'The same setup is not worth the same at a busy hour and at a dead one.',
          mistake: 'Trading breakouts in the quiet hours, when few participants can carry them.',
          terms: ['liquidity', 'spread']
        },
        {
          id: 'openingRange',
          title: 'Opening range',
          difficulty: 'Intermediate',
          definition:
            'The high and the low of the first minutes of a session (often 15, 30 or 60) frame the first battle of the day.',
          figures: ['OpeningRange'],
          points: [
            'A close outside the range suggests a side for the session; a return inside cancels it.'
          ],
          depth: [
            'Compare the width of the range with the daily ATR. If the range already covers most of a normal day, little room is left.'
          ],
          takeaway: 'Fix the length of the range beforehand and never change it during the day.',
          terms: ['openingRange', 'breakout']
        }
      ]
    },
    {
      id: 'wyckoff',
      title: 'Wyckoff method',
      concepts: [
        {
          id: 'method',
          title: 'What the Wyckoff method is',
          difficulty: 'Advanced',
          definition:
            'The Wyckoff method reads trading ranges through price, volume and time, to guess whether large participants are buying or selling. It comes from Richard Wyckoff, a broker and publisher of the early 20th century.',
          points: [
            'Three laws say why price moves: supply and demand, cause and effect, effort versus result.',
            'A cycle and five phases say where the market is: at the start of a range, in its middle, or about to leave it.',
            'A few events (spring, UTAD, SOS, SOW) say when a side has shown itself.'
          ],
          takeaway: 'It is a way to read a range in context, not a set of automatic signals.',
          mistake:
            'Imagining one hidden hand behind every range. The labels describe behavior, they do not prove who is trading.',
          terms: ['wyckoff']
        },
        {
          id: 'lawSupply',
          title: 'Law 1: supply and demand',
          difficulty: 'Advanced',
          definition:
            'Price rises when demand exceeds supply, falls when supply exceeds demand, and moves sideways when they balance.',
          figures: ['SupplyDemand'],
          takeaway:
            'Compare the bars that rise with the bars that fall: size, close and volume tell which side is pressing.',
          terms: ['wyckoff']
        },
        {
          id: 'lawCause',
          title: 'Law 2: cause and effect',
          difficulty: 'Advanced',
          definition:
            'The range is the cause, the trend that follows is the effect. A longer preparation can feed a longer move.',
          points: [
            'Wyckoff estimated the effect with the width of the range on a point-and-figure chart. It is an estimate, not a promise.'
          ],
          takeaway: 'Do not expect a multi-month trend from a range of a few bars.',
          terms: ['wyckoff', 'measuredMove']
        },
        {
          id: 'lawEffort',
          title: 'Law 3: effort versus result',
          difficulty: 'Advanced',
          definition:
            'Volume is the effort, the price move is the result. When they disagree, someone is absorbing the orders.',
          figures: ['EffortResult'],
          takeaway: 'Heavy volume with no progress is a warning for the side that is pushing.',
          mistake:
            'Reading high volume as bullish or bearish by itself. It only has meaning next to its result.',
          terms: ['wyckoff', 'absorption']
        },
        {
          id: 'cycle',
          title: 'The market cycle',
          difficulty: 'Advanced',
          definition:
            'Four stages follow one another: accumulation (range at the bottom), markup, distribution (range at the top) and markdown.',
          figures: ['MarketCycle'],
          points: [
            'A range can also be a pause inside a trend: re-accumulation in a rise, redistribution in a fall.'
          ],
          takeaway:
            'While it forms, a range does not say which of the two it is. The last phases do.',
          terms: ['wyckoff', 'range']
        },
        {
          id: 'phases',
          title: 'The five phases of a range',
          difficulty: 'Advanced',
          definition:
            'Phases A to E describe the path from the end of a trend to the start of the next.',
          table: {
            head: ['Phase', 'Role', 'What to look for'],
            rows: [
              ['A', 'Stops the old trend', 'Climax, automatic reaction, secondary test'],
              ['B', 'Builds the cause', 'Swings between the edges, volume that dries up'],
              ['C', 'Tests the last orders', 'Spring or UTAD'],
              ['D', 'Shows the winner', 'SOS and LPS, or SOW and LPSY'],
              ['E', 'Leaves the range', 'The new trend, out in the open']
            ]
          },
          takeaway: 'Phase B is waiting time. Most trades of the method belong to C and D.',
          mistake: 'Buying the climax of phase A. The range has only just started.',
          terms: ['wyckoff']
        },
        {
          id: 'accumulation',
          title: 'Accumulation, annotated',
          difficulty: 'Advanced',
          definition:
            'After a fall, large buyers absorb the supply inside a range before the markup.',
          figures: ['WyckoffAccumulation'],
          table: {
            head: ['Event', 'Meaning'],
            rows: [
              ['PS', 'Preliminary support: buying appears, the fall is not over'],
              ['SC', 'Selling climax: panic, very high volume, wide bar'],
              ['AR', 'Automatic rally: selling dries up; its high marks the top of the range'],
              ['ST', 'Secondary test: back near the low on less volume'],
              ['Spring', 'Brief break of the support, bought back'],
              ['SOS', 'Sign of strength: rally above the range on high volume'],
              ['LPS', 'Last point of support: quiet pullback that holds']
            ]
          },
          takeaway: 'Volume should be loud on the SC and the SOS, and quiet on the tests.',
          mistake:
            'Forcing every label onto a chart. Many real ranges skip events, and some have no spring.',
          terms: ['spring', 'sos']
        },
        {
          id: 'distribution',
          title: 'Distribution, annotated',
          difficulty: 'Advanced',
          definition:
            'After a rise, large holders sell to late buyers inside a range before the markdown.',
          figures: ['WyckoffDistribution'],
          table: {
            head: ['Event', 'Meaning'],
            rows: [
              ['PSY', 'Preliminary supply: the first large selling'],
              ['BC', 'Buying climax: euphoria, very high volume'],
              ['AR', 'Automatic reaction: its low marks the bottom of the range'],
              ['ST', 'Secondary test of the high, on less volume'],
              ['UTAD', 'Upthrust after distribution: a break above that fails'],
              ['SOW', 'Sign of weakness: a decline to or below the support, on volume'],
              ['LPSY', 'Last point of supply: a weak rally that dies']
            ]
          },
          takeaway:
            'Accumulation and distribution look alike at first. Compare the volume of the rallies with that of the declines.',
          mistake: 'Assuming that a range after a rise must be distribution. It may be a pause.',
          terms: ['utad', 'sow']
        },
        {
          id: 'springSos',
          title: 'Spring then SOS',
          difficulty: 'Advanced',
          definition:
            'The spring takes the stops below the support. The sign of strength proves that demand is now in control.',
          figures: ['SpringSos'],
          steps: [
            'Price dips below the support and returns inside the range.',
            'A test on low volume holds above the low of the spring.',
            'A rally on high volume passes the top of the range (SOS).',
            'The pullback (LPS) holds on low volume.'
          ],
          takeaway: 'The low of the spring is the invalidation: below it, the idea is wrong.',
          mistake:
            'Buying the break itself, before the return inside. Most breaks of a support are not springs.',
          terms: ['spring', 'sos', 'invalidation']
        },
        {
          id: 'utadSow',
          title: 'UTAD then SOW',
          difficulty: 'Advanced',
          definition:
            'The mirror image: a failed break above the range, then a decline that shows supply in control.',
          figures: ['UtadSow'],
          points: [
            'SOW, sign of weakness: a decline on volume that reaches or breaks the support.',
            'LPSY, last point of supply: the weak rally that follows and dies under the old range.'
          ],
          takeaway: 'The high of the UTAD is the invalidation of the bearish idea.',
          terms: ['utad', 'sow', 'invalidation']
        },
        {
          id: 'volume',
          title: 'Reading volume: absorption, weakness, strength',
          difficulty: 'Advanced',
          definition:
            'The same amount of volume says different things depending on what price does with it.',
          figures: ['VolumeReading'],
          points: [
            'Absorption: heavy selling, yet no new low. Someone buys all of it.',
            'Weakness: new highs on shrinking volume. Fewer and fewer buyers.',
            'Strength: a rally whose volume grows with it.'
          ],
          depth: [
            'Spot currencies have no central volume: the figure shown is that of one broker or a count of ticks. Use these readings with care there.'
          ],
          takeaway: 'Always read volume and price together.',
          terms: ['absorption']
        }
      ]
    },
    elliott,
    mechanics
  ]
}
