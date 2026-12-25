// Services that only need an API key (no symbols to search): their keys are set in Settings > Market data > Data sources.
// COINALYZE: daily liquidations (liquidations.ts). FRED: the US macro series (macro.ts), much more reliable than the CSV page.
export interface ServiceDef {
  id: string
  name: string
  fields: { id: string; label: string }[]
}

export const COINALYZE_SERVICE = 'coinalyze'
export const FRED_SERVICE = 'fred'
export const SERVICE_KEY_FIELDS = ['apiKey']

export const SERVICES: ServiceDef[] = [
  {
    id: COINALYZE_SERVICE,
    name: 'Coinalyze (liquidations)',
    fields: [{ id: 'apiKey', label: 'Coinalyze API key' }]
  },
  {
    id: FRED_SERVICE,
    name: 'FRED (US macro series)',
    fields: [{ id: 'apiKey', label: 'FRED API key (32 characters)' }]
  }
]
