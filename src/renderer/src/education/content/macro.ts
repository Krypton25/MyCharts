import type { EduTab } from '../types'

export const macro: EduTab = {
  id: 'macro',
  title: 'Macro',
  topics: [
    {
      id: 'policy',
      title: 'Monetary policy',
      concepts: [
        {
          id: 'rates',
          title: 'Policy rates',
          difficulty: 'Beginner',
          definition:
            'A central bank steers a short-term interest rate. Raising it slows credit and demand (tightening), lowering it supports them (easing).',
          points: [
            'Higher rates make future profits worth less today and make cash more attractive: often a headwind for expensive assets.',
            'The effect on the economy is slow: it takes many months.'
          ],
          takeaway: 'Markets react to changes in expectations, not only to the decision itself.',
          mistake: 'Expecting stocks to rise on every cut. A cut in a crisis comes with bad news.',
          terms: ['policyRate']
        },
        {
          id: 'cycle',
          title: 'The policy cycle',
          difficulty: 'Intermediate',
          definition:
            'Rates usually rise when inflation is too high, hold while it calms down, then fall when growth weakens or inflation is back near its goal.',
          figures: ['PolicyCycle'],
          points: [
            'The drawing is a simplified cycle: lengths and heights change each time, and phases can be skipped.'
          ],
          depth: [
            'Rate futures show what traders expect for the next meetings. The surprise is the gap between the decision, the tone of the statement and those expectations.'
          ],
          takeaway: 'Know the phase, and what the market already expects.',
          mistake: 'Drawing an exact calendar from the past cycles.',
          terms: ['policyRate', 'cpi']
        }
      ]
    },
    {
      id: 'inflation',
      title: 'Inflation & growth',
      concepts: [
        {
          id: 'inflation',
          title: 'Inflation: a speed, not a level',
          difficulty: 'Beginner',
          definition:
            'Inflation is the speed at which prices rise. When it falls from 8% to 3%, prices still rise, only more slowly.',
          figures: ['InflationIndex'],
          formula: {
            rule: 'Yearly inflation = (index now ÷ index one year ago − 1) × 100',
            example: 'Index from 300 to 309: 309 ÷ 300 − 1 = 3%.',
            where: [
              [
                'index',
                'the consumer price index: the price of a fixed basket of goods and services, compared with a base period'
              ]
            ]
          },
          points: [
            'CPI, the consumer price index: the best-known measure in the US, published first.',
            'PCE, the price index of consumer spending: broader, and the one the 2% goal of the Federal Reserve is set on.'
          ],
          takeaway: 'Disinflation = slower rise. Deflation = falling prices.',
          mistake: 'Reading "inflation falls" as "prices fall".',
          terms: ['cpi']
        },
        {
          id: 'indicators',
          title: 'The figures to know',
          difficulty: 'Beginner',
          definition:
            'A few regular releases shape the expectations on rates and growth. Here for the United States.',
          table: {
            head: ['Release', 'Measures', 'Frequency'],
            rows: [
              ['CPI', 'Prices paid by consumers', 'Monthly'],
              [
                'PCE',
                'Consumer prices, wider basket; the goal of the Federal Reserve is set on it',
                'Monthly'
              ],
              ['Jobs report', 'Jobs created, unemployment, wages', 'Monthly'],
              ['GDP', 'Total production', 'Quarterly, then revised']
            ]
          },
          points: ['"Core" versions leave out food and energy, which vary a lot.'],
          depth: [
            'The PCE usually reads a little lower than the CPI: housing weighs less in it and its basket adapts to what people buy.'
          ],
          takeaway: 'Put the dates in your calendar, even when trading from charts only.',
          terms: ['cpi', 'gdp']
        },
        {
          id: 'reaction',
          title: 'How a market reacts to a release',
          difficulty: 'Intermediate',
          definition:
            'What moves price is the surprise: the gap between the figure and what was expected.',
          figures: ['DataRelease'],
          table: {
            head: ['Case', 'Frequent reaction'],
            rows: [
              ['As expected', 'Small move, or a return of the last one'],
              ['Clear surprise', 'Fast move, then a search for direction'],
              ['Mixed details', 'Spike both ways']
            ]
          },
          points: [
            'During the first seconds the spread widens and stops fill far from their level.'
          ],
          takeaway:
            'Good news can push prices down: a strong job market may mean higher rates for longer.',
          mistake: 'Holding a leveraged position through the release with a close stop.',
          terms: ['slippage', 'spread']
        }
      ]
    },
    {
      id: 'liquidity',
      title: 'Liquidity',
      concepts: [
        {
          id: 'balance',
          title: 'Central bank balance sheets',
          difficulty: 'Intermediate',
          definition:
            'By buying bonds (QE) a central bank creates reserves and its balance sheet grows. By letting them mature or selling them (QT) it shrinks.',
          figures: ['BalanceSheet'],
          takeaway:
            'More liquidity often supports risky assets, with irregular delays and many exceptions.',
          mistake:
            'Laying a balance sheet over a stock index and concluding that one drives the other. Two rising curves always look alike.',
          terms: ['qt', 'liquidity']
        },
        {
          id: 'money',
          title: 'Money supply',
          difficulty: 'Intermediate',
          definition:
            'M2 adds cash, deposits and other money that can be spent quickly. It grows mainly when banks lend.',
          points: [
            'Its yearly change says more than its level.',
            'Its link with inflation is loose and slow, and changes with how fast money circulates.'
          ],
          depth: [
            'Some analysts use a net liquidity measure for the United States: central bank balance sheet − Treasury account − reverse repo. It is a rule of thumb, not an official statistic.'
          ],
          takeaway: 'A background indicator, over quarters. Useless for tomorrow.',
          terms: ['m2', 'qt']
        }
      ]
    },
    {
      id: 'bonds',
      title: 'Bonds & currencies',
      concepts: [
        {
          id: 'yield',
          title: 'Bond price and yield',
          difficulty: 'Beginner',
          definition:
            'A bond pays fixed coupons. When its price falls, those same coupons represent a higher return: price and yield move in opposite directions.',
          figures: ['BondSeesaw'],
          formula: {
            rule: 'Current yield = yearly coupon ÷ price',
            example: 'Coupon of 40: 40 ÷ 1,000 = 4%. At a price of 800: 40 ÷ 800 = 5%.',
            where: [
              ['yearly coupon', 'the interest the bond pays each year, in money'],
              ['price', 'what the bond costs on the market today']
            ]
          },
          depth: [
            'The yield to maturity also counts the repayment at the end. The longer the bond, the more its price reacts to rates.'
          ],
          takeaway: '"Yields rise" means "bonds fall".',
          terms: ['yield']
        },
        {
          id: 'curve',
          title: 'The yield curve and its inversion',
          difficulty: 'Intermediate',
          definition:
            'The curve lines up the yields of government bonds by maturity. It is inverted when short yields are above long ones.',
          figures: ['YieldCurves'],
          points: [
            'Normal: lending for longer pays more.',
            'Inverted: investors expect lower rates, often because they expect a slowdown.'
          ],
          depth: [
            'In the United States, inversions came before most recessions of the last decades, but with delays from a few months to about two years, and with false signals.'
          ],
          takeaway: 'A warning about the climate, not a timing tool.',
          mistake: 'Selling everything on the day of the inversion.',
          terms: ['yieldCurve', 'yield']
        },
        {
          id: 'real',
          title: 'Real yields and gold',
          difficulty: 'Advanced',
          definition:
            'The real yield is what remains after inflation. Gold pays no interest, so it often suffers when real yields rise.',
          figures: ['RealYieldsGold'],
          formula: {
            rule: 'Real yield ≈ nominal yield − expected inflation',
            example: '4.5% − 2.5% = 2%. The exact calculation, 1.045 ÷ 1.025 − 1, gives 1.95%.',
            where: [
              ['nominal yield', 'the yield shown on the market'],
              [
                'expected inflation',
                'the yearly rise in prices that investors expect over the life of the bond'
              ],
              ['≈', 'about equal to']
            ]
          },
          points: [
            'The link was strong for years, then gold rose from 2022 on despite high real yields: other buyers, central banks among them, weighed more.'
          ],
          takeaway: 'A frequent relation, not a law. Check that it still holds before using it.',
          mistake: 'Trading gold from real yields alone.',
          terms: ['realYield', 'correlation']
        },
        {
          id: 'dxy',
          title: 'The dollar and Bitcoin',
          difficulty: 'Advanced',
          definition:
            'The DXY measures the dollar against six currencies. A strong dollar often goes with tighter financial conditions, a headwind for risky assets.',
          figures: ['DxyBtc'],
          points: [
            'The correlation between the DXY and Bitcoin changes over time: often negative, sometimes zero or positive for months.'
          ],
          depth: ['The euro weighs about 58% of the DXY: it is largely an inverted EUR/USD.'],
          takeaway: 'Context for a view of several weeks, never an entry signal.',
          mistake:
            'Taking a correlation for a cause. Both can react to a third factor, such as rates.',
          terms: ['dxy', 'correlation']
        }
      ]
    },
    {
      id: 'intermarket',
      title: 'Intermarket',
      concepts: [
        {
          id: 'map',
          title: 'Who moves with whom',
          difficulty: 'Intermediate',
          definition:
            'Markets influence one another through rates, growth, inflation and the dollar. These links are tendencies that come and go.',
          table: {
            head: ['Relation', 'Frequent tendency', 'When it breaks'],
            rows: [
              [
                'Stocks / bonds',
                'Bonds cushion a growth scare',
                'Inflation shock: both fall, as in 2022'
              ],
              ['Dollar / commodities', 'Opposite: they are priced in dollars', 'Supply shocks'],
              ['Copper, oil / growth', 'Rise with activity', 'War, production cuts'],
              ['Gold / real yields', 'Opposite', 'Strong demand from central banks'],
              [
                'BTC / technology stocks',
                'Same direction in many periods',
                'Events specific to crypto'
              ]
            ]
          },
          takeaway: 'Correlation describes the past. It proves no cause and promises nothing.',
          mistake: 'Holding a position because "it always follows" another market.',
          terms: ['correlation', 'riskOn']
        },
        {
          id: 'check',
          title: 'Checking a relation before using it',
          difficulty: 'Advanced',
          definition:
            'A relation is worth something if it has an economic reason and still holds in recent data.',
          steps: [
            'State the reason in one sentence. No reason, no relation.',
            'Compare the changes (returns), not the levels.',
            'Measure it over several periods, for instance 30, 90 and 250 days.',
            'Decide beforehand what will make you drop it.'
          ],
          takeaway: 'A correlation that changes sign from one period to the next cannot be traded.',
          terms: ['correlation', 'overfitting']
        }
      ]
    },
    {
      id: 'regimes',
      title: 'Regimes',
      concepts: [
        {
          id: 'grid',
          title: 'Growth and inflation: four climates',
          difficulty: 'Intermediate',
          definition:
            'Crossing the direction of growth with that of inflation gives four regimes, each kinder to some assets.',
          figures: ['RegimeGrid'],
          points: [
            'Stagflation, weak growth with high inflation, is the hardest one: shares and bonds can fall together.',
            'Tendencies seen on average in the past, with wide differences from one episode to the next.'
          ],
          takeaway: 'Ask which regime prices already reflect, not only which one we are in.',
          mistake:
            'Waiting for an official recession: it is announced months after it starts, and markets often turn before.',
          terms: ['stagflation', 'gdp']
        },
        {
          id: 'riskOnOff',
          title: 'Risk-on, risk-off',
          difficulty: 'Beginner',
          definition:
            'In risk-on periods, money goes to stocks, credit and crypto. In risk-off periods, it takes refuge in assets seen as safe.',
          figures: ['RiskOnOff'],
          points: [
            'Clues: volatility indexes, credit spreads, the dollar, the yen, the leadership of defensive stocks.'
          ],
          depth: [
            'No refuge is certain: in a rush for cash, even gold and government bonds can be sold.'
          ],
          takeaway: 'A good stock setup has fewer chances on a risk-off day.',
          mistake:
            'Holding several "different" risky assets in a risk-off period: they fall together.',
          terms: ['riskOn', 'correlation']
        }
      ]
    }
  ]
}
