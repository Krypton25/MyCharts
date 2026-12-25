// The company behind a fund, found from the fund's name: the funds of one issuer all show the issuer's logo.
// The sites are the ones under which the logo service files each issuer (checked one by one). An issuer it lacks, or
// files with a wrong picture (Grayscale), is not here: its funds use the site given by the service, or a drawn badge.

// Brands only used for funds: the brand is enough. "SPDR" may come anywhere ("Utilities Select Sector SPDR Fund").
const FUND_BRANDS: [RegExp, string][] = [
  [/^iShares\b/i, 'ishares.com'],
  [/\bSPDR\b/i, 'ssga.com'],
  [/^ProShares\b/i, 'proshares.com'],
  [/^Direxion\b/i, 'direxion.com'],
  [/^KraneShares\b/i, 'kraneshares.com'],
  [/^GraniteShares\b/i, 'graniteshares.com'],
  [/^YieldMax\b/i, 'yieldmaxetfs.com'],
  [/^Xtrackers\b/i, 'xtrackers.com'],
  [/^BetaShares\b/i, 'betashares.com.au']
]

// Brands that are also companies ("Fidelity National Financial"): the name must say it is a fund too
const COMPANY_BRANDS: [RegExp, string][] = [
  [/^BlackRock\b/i, 'blackrock.com'],
  [/^Vanguard\b/i, 'vanguard.com'],
  [/^State Street\b/i, 'ssga.com'],
  [/^Invesco\b/i, 'invesco.com'],
  [/^ARK\b/i, 'ark-funds.com'],
  [/^(Global X|Horizons|BetaPro)\b/i, 'globalxetfs.com'],
  [/^VanEck\b/i, 'vaneck.com'],
  [/^WisdomTree\b/i, 'wisdomtree.com'],
  [/^Schwab\b/i, 'schwab.com'],
  [/^Fidelity\b/i, 'fidelity.com'],
  [/^BMO\b/i, 'bmo.com'],
  [/^Bitwise\b/i, 'bitwiseinvestments.com'],
  [/^Franklin\b/i, 'franklintempleton.com'],
  [/^First Trust\b/i, 'ftportfolios.com'],
  [/^JPMorgan\b/i, 'jpmorgan.com'],
  [/^Goldman Sachs\b/i, 'goldmansachs.com'],
  [
    /^United States (Oil|Natural Gas|Copper|Gasoline|Brent|12 Month|Commodity)\b/i,
    'uscfinvestments.com'
  ],
  [/^Amplify\b/i, 'amplifyetfs.com'],
  [/^Purpose\b/i, 'purposeinvest.com'],
  [/^Evolve\b/i, 'evolveetfs.com'],
  [/^CI\b/, 'ci.com'],
  [/^PIMCO\b/i, 'pimco.com'],
  [/^(Dimensional|DFA)\b/i, 'dimensional.com'],
  [/^Avantis\b/i, 'avantisinvestors.com'],
  [/^Sprott\b/i, 'sprott.com'],
  [/^Defiance\b/i, 'defianceetfs.com'],
  [/^REX\b/i, 'rexshares.com'],
  [/^Simplify\b/i, 'simplify.us'],
  [/^Roundhill\b/i, 'roundhillinvestments.com'],
  [/^Hamilton (?!Lane\b)/i, 'hamiltonetfs.com'],
  [/^Harvest\b/i, 'harvestportfolios.com'],
  [/^TD\b/, 'td.com'],
  [/^RBC\b/, 'rbc.com'],
  [/^Amundi\b/i, 'amundi.com'],
  [/^Nuveen\b/i, 'nuveen.com'],
  [/^CoinShares\b/i, 'coinshares.com']
]
const SAYS_FUND = /\b(ETFs?|ETNs?|ETPs?|ETC|UCITS|Funds?|Trust|Index|Idx|Shares)\b/i

// Website of the issuer of a fund, null when the name is not the one of a fund of a known issuer
export function fundIssuerSite(name: string): string | null {
  const site = (brands: [RegExp, string][]): string | null =>
    brands.find(([brand]) => brand.test(name.trim()))?.[1] ?? null
  return site(FUND_BRANDS) ?? (SAYS_FUND.test(name) ? site(COMPANY_BRANDS) : null)
}
