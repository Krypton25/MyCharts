import type { OverviewTabId } from '../../../shared/marketOverview'

// Stocks of the heatmap at the top of the Market overview, by sector, all traded in the US: the source of this edition
// has no other market, so the companies of the other regions are those also listed there.

export interface HeatmapSector {
  name: string
  stocks: [symbol: string, name: string][]
}

export interface HeatmapDef {
  title: string
  sectors: HeatmapSector[]
}

const MAPS: Partial<Record<OverviewTabId, HeatmapDef>> = {
  us: {
    title: 'US large caps by sector',
    sectors: [
      {
        name: 'Technology',
        stocks: [
          ['AAPL', 'Apple'],
          ['MSFT', 'Microsoft'],
          ['NVDA', 'Nvidia'],
          ['AVGO', 'Broadcom'],
          ['ORCL', 'Oracle'],
          ['AMD', 'AMD'],
          ['CRM', 'Salesforce'],
          ['CSCO', 'Cisco'],
          ['IBM', 'IBM'],
          ['ADBE', 'Adobe'],
          ['INTC', 'Intel'],
          ['QCOM', 'Qualcomm'],
          ['TXN', 'Texas Instruments'],
          ['MU', 'Micron'],
          ['AMAT', 'Applied Materials'],
          ['NOW', 'ServiceNow'],
          ['PLTR', 'Palantir']
        ]
      },
      {
        name: 'Communication',
        stocks: [
          ['GOOGL', 'Alphabet'],
          ['META', 'Meta'],
          ['NFLX', 'Netflix'],
          ['DIS', 'Disney'],
          ['TMUS', 'T-Mobile'],
          ['VZ', 'Verizon'],
          ['T', 'AT&T']
        ]
      },
      {
        name: 'Consumer',
        stocks: [
          ['AMZN', 'Amazon'],
          ['TSLA', 'Tesla'],
          ['HD', 'Home Depot'],
          ['MCD', "McDonald's"],
          ['NKE', 'Nike'],
          ['SBUX', 'Starbucks'],
          ['LOW', "Lowe's"],
          ['BKNG', 'Booking'],
          ['WMT', 'Walmart'],
          ['COST', 'Costco'],
          ['PG', 'Procter & Gamble'],
          ['KO', 'Coca-Cola'],
          ['PEP', 'PepsiCo'],
          ['PM', 'Philip Morris']
        ]
      },
      {
        name: 'Financials',
        stocks: [
          ['BRK.B', 'Berkshire Hathaway'],
          ['JPM', 'JPMorgan'],
          ['V', 'Visa'],
          ['MA', 'Mastercard'],
          ['BAC', 'Bank of America'],
          ['WFC', 'Wells Fargo'],
          ['GS', 'Goldman Sachs'],
          ['MS', 'Morgan Stanley'],
          ['C', 'Citigroup'],
          ['AXP', 'American Express'],
          ['BLK', 'BlackRock'],
          ['SCHW', 'Schwab']
        ]
      },
      {
        name: 'Health care',
        stocks: [
          ['LLY', 'Eli Lilly'],
          ['UNH', 'UnitedHealth'],
          ['JNJ', 'Johnson & Johnson'],
          ['ABBV', 'AbbVie'],
          ['MRK', 'Merck'],
          ['PFE', 'Pfizer'],
          ['TMO', 'Thermo Fisher'],
          ['ABT', 'Abbott'],
          ['AMGN', 'Amgen'],
          ['ISRG', 'Intuitive Surgical']
        ]
      },
      {
        name: 'Industrials',
        stocks: [
          ['GE', 'GE Aerospace'],
          ['CAT', 'Caterpillar'],
          ['BA', 'Boeing'],
          ['HON', 'Honeywell'],
          ['UNP', 'Union Pacific'],
          ['RTX', 'RTX'],
          ['LMT', 'Lockheed Martin'],
          ['DE', 'Deere'],
          ['UPS', 'UPS'],
          ['GEV', 'GE Vernova']
        ]
      },
      {
        name: 'Energy and materials',
        stocks: [
          ['XOM', 'Exxon Mobil'],
          ['CVX', 'Chevron'],
          ['COP', 'ConocoPhillips'],
          ['SLB', 'SLB'],
          ['LIN', 'Linde'],
          ['FCX', 'Freeport-McMoRan'],
          ['NEM', 'Newmont'],
          ['SHW', 'Sherwin-Williams']
        ]
      },
      {
        name: 'Utilities and real estate',
        stocks: [
          ['NEE', 'NextEra'],
          ['SO', 'Southern'],
          ['DUK', 'Duke'],
          ['CEG', 'Constellation'],
          ['PLD', 'Prologis'],
          ['AMT', 'American Tower'],
          ['EQIX', 'Equinix']
        ]
      }
    ]
  },
  canada: {
    title: 'Canadian companies listed in the US',
    sectors: [
      {
        name: 'Financials',
        stocks: [
          ['RY', 'Royal Bank'],
          ['TD', 'TD Bank'],
          ['BMO', 'Bank of Montreal'],
          ['BNS', 'Scotiabank'],
          ['CM', 'CIBC'],
          ['BN', 'Brookfield'],
          ['BAM', 'Brookfield Asset Management'],
          ['MFC', 'Manulife'],
          ['SLF', 'Sun Life']
        ]
      },
      {
        name: 'Energy',
        stocks: [
          ['ENB', 'Enbridge'],
          ['CNQ', 'Canadian Natural'],
          ['SU', 'Suncor'],
          ['TRP', 'TC Energy'],
          ['CVE', 'Cenovus'],
          ['IMO', 'Imperial Oil'],
          ['PBA', 'Pembina']
        ]
      },
      {
        name: 'Materials',
        stocks: [
          ['AEM', 'Agnico Eagle'],
          ['B', 'Barrick'],
          ['WPM', 'Wheaton Precious'],
          ['FNV', 'Franco-Nevada'],
          ['NTR', 'Nutrien'],
          ['TECK', 'Teck'],
          ['KGC', 'Kinross'],
          ['CCJ', 'Cameco'],
          ['PAAS', 'Pan American Silver'],
          ['AGI', 'Alamos Gold']
        ]
      },
      {
        name: 'Industrials',
        stocks: [
          ['CP', 'CPKC'],
          ['CNI', 'CN Rail'],
          ['WCN', 'Waste Connections'],
          ['TRI', 'Thomson Reuters'],
          ['CAE', 'CAE']
        ]
      },
      {
        name: 'Technology',
        stocks: [
          ['SHOP', 'Shopify'],
          ['CLS', 'Celestica'],
          ['GIB', 'CGI'],
          ['OTEX', 'Open Text']
        ]
      },
      {
        name: 'Consumer',
        stocks: [
          ['QSR', 'Restaurant Brands'],
          ['GIL', 'Gildan'],
          ['MGA', 'Magna']
        ]
      },
      {
        name: 'Utilities and telecom',
        stocks: [
          ['FTS', 'Fortis'],
          ['BCE', 'BCE'],
          ['TU', 'Telus'],
          ['RCI', 'Rogers']
        ]
      }
    ]
  },
  europe: {
    title: 'European companies listed in the US',
    sectors: [
      {
        name: 'Technology',
        stocks: [
          ['ASML', 'ASML'],
          ['SAP', 'SAP'],
          ['ARM', 'Arm'],
          ['SPOT', 'Spotify'],
          ['NXPI', 'NXP'],
          ['STM', 'STMicroelectronics'],
          ['NOK', 'Nokia'],
          ['ERIC', 'Ericsson']
        ]
      },
      {
        name: 'Financials',
        stocks: [
          ['HSBC', 'HSBC'],
          ['SAN', 'Santander'],
          ['UBS', 'UBS'],
          ['BBVA', 'BBVA'],
          ['ING', 'ING'],
          ['BCS', 'Barclays'],
          ['LYG', 'Lloyds'],
          ['NWG', 'NatWest'],
          ['DB', 'Deutsche Bank'],
          ['PUK', 'Prudential']
        ]
      },
      {
        name: 'Health care',
        stocks: [
          ['NVO', 'Novo Nordisk'],
          ['NVS', 'Novartis'],
          ['AZN', 'AstraZeneca'],
          ['SNY', 'Sanofi'],
          ['GSK', 'GSK'],
          ['ALC', 'Alcon']
        ]
      },
      {
        name: 'Consumer',
        stocks: [
          ['UL', 'Unilever'],
          ['BUD', 'AB InBev'],
          ['RACE', 'Ferrari'],
          ['DEO', 'Diageo'],
          ['BTI', 'British American Tobacco'],
          ['STLA', 'Stellantis']
        ]
      },
      {
        name: 'Industrials',
        stocks: [
          ['FERG', 'Ferguson'],
          ['RYAAY', 'Ryanair'],
          ['RELX', 'RELX'],
          ['CRH', 'CRH']
        ]
      },
      {
        name: 'Energy and materials',
        stocks: [
          ['SHEL', 'Shell'],
          ['BP', 'BP'],
          ['TTE', 'TotalEnergies'],
          ['EQNR', 'Equinor'],
          ['E', 'Eni'],
          ['RIO', 'Rio Tinto'],
          ['MT', 'ArcelorMittal']
        ]
      },
      {
        name: 'Utilities and telecom',
        stocks: [
          ['NGG', 'National Grid'],
          ['VOD', 'Vodafone']
        ]
      }
    ]
  },
  asia: {
    title: 'Asia-Pacific companies listed in the US',
    sectors: [
      {
        name: 'Technology',
        stocks: [
          ['TSM', 'TSMC'],
          ['SKHY', 'SK Hynix'],
          ['SONY', 'Sony'],
          ['INFY', 'Infosys'],
          ['ASX', 'ASE'],
          ['UMC', 'UMC'],
          ['BIDU', 'Baidu'],
          ['NTES', 'NetEase'],
          ['WIT', 'Wipro'],
          ['BILI', 'Bilibili']
        ]
      },
      {
        name: 'Consumer',
        stocks: [
          ['BABA', 'Alibaba'],
          ['PDD', 'PDD'],
          ['JD', 'JD.com'],
          ['SE', 'Sea'],
          ['GRAB', 'Grab'],
          ['CPNG', 'Coupang'],
          ['TM', 'Toyota'],
          ['HMC', 'Honda'],
          ['NIO', 'NIO'],
          ['XPEV', 'XPeng'],
          ['LI', 'Li Auto'],
          ['TCOM', 'Trip.com'],
          ['YUMC', 'Yum China']
        ]
      },
      {
        name: 'Financials',
        stocks: [
          ['HDB', 'HDFC Bank'],
          ['IBN', 'ICICI Bank'],
          ['MUFG', 'Mitsubishi UFJ'],
          ['SMFG', 'Sumitomo Mitsui'],
          ['MFG', 'Mizuho'],
          ['NMR', 'Nomura'],
          ['BEKE', 'KE Holdings'],
          ['KB', 'KB Financial'],
          ['SHG', 'Shinhan']
        ]
      },
      {
        name: 'Industrials and materials',
        stocks: [
          ['BHP', 'BHP'],
          ['TAK', 'Takeda'],
          ['PKX', 'POSCO'],
          ['WDS', 'Woodside']
        ]
      },
      {
        name: 'Energy and telecom',
        stocks: [
          ['KEP', 'Korea Electric'],
          ['CHT', 'Chunghwa Telecom'],
          ['TLK', 'Telkom Indonesia']
        ]
      }
    ]
  }
}

export const heatmapOf = (tab: OverviewTabId): HeatmapDef | null => MAPS[tab] ?? null
