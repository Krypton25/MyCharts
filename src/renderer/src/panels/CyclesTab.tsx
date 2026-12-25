import { useMemo } from 'react'
import CycleSignals from '../components/CycleSignals'
import CycleYears from '../components/CycleYears'
import RoiChart from '../components/RoiChart'
import type { AltSeason, EtfFlows } from '../../../shared/onchain'

interface Props {
  detail: (id: string) => React.ReactNode // a detailed chart of the tab, by its id in btcLayout
  alt: AltSeason | null
  etf: EtfFlows | null
  openInTab: (providerId: string, symbol: string, chartType?: 'line') => void
}

// The Cycles tab: where the market stands in its cycle, then how this year and this cycle compare with the others
function CyclesTab({ detail, alt, etf, openInTab }: Props): React.JSX.Element {
  const extras = useMemo(
    () => ({
      'alt-season': alt?.index === undefined ? [] : [{ t: Date.now() / 1000, v: alt.index }],
      'etf-outflow-days': etf?.outflowRuns ?? []
    }),
    [alt, etf]
  )
  return (
    <>
      <CycleYears />
      {detail('market-phases')}
      <CycleSignals extras={extras} openInTab={openInTab} />
      {detail('price-cycles')}
      <RoiChart />
      {detail('puell')}
      {detail('profit-loss')}
    </>
  )
}

export default CyclesTab
