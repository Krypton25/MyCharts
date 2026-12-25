import {
  AgentIcon,
  BellIcon,
  BitcoinIcon,
  BookIcon,
  BookmarkIcon,
  CalendarIcon,
  ChainIcon,
  DollarIcon,
  FlameIcon,
  GearIcon,
  HarmonicsIcon,
  MtfIcon,
  PenIcon,
  PineIcon,
  TargetIcon,
  TreeIcon,
  TrendIcon
} from '../components/Icons'
import { lazy, type ComponentType } from 'react'
import type { TextKey } from '../i18n'
import type { IndicatorsApi } from '../lib/useIndicatorManager'
import type { Timeframe } from '../../../shared/types'
import { EDITION } from '../../../shared/edition'

// Each panel is loaded the first time it is opened (the Pine editor brings Monaco, the ₿ panel its charts): the
// window starts with none of them parsed
const ObjectTreePanel = lazy(() => import('./ObjectTreePanel'))
const PineEditorPanel = lazy(() => import('./PineEditorPanel'))
const WatchlistPanel = lazy(() => import('./WatchlistPanel'))
const AlertsPanel = lazy(() => import('./AlertsPanel'))
const CalendarPanel = lazy(() => import('./CalendarPanel'))
const HotPanel = lazy(() => import('./HotPanel'))
const ScreenerPanel = lazy(() => import('./ScreenerPanel'))
const OnchainPanel = lazy(() => import('./OnchainPanel'))
const StrategyPanel = lazy(() => import('./StrategyPanel'))
const OptionsPanel = lazy(() => import('./OptionsPanel'))
const JournalPanel = lazy(() => import('./JournalPanel'))
const PaperPanel = lazy(() => import('./PaperPanel'))
const MacroPanel = lazy(() => import('./MacroPanel'))
const MtfPanel = lazy(() => import('./MtfPanel'))
const PatternsPanel = lazy(() => import('./PatternsPanel'))
const EducationPanel = lazy(() => import('./EducationPanel'))
const AgentPanel = lazy(() => import('./AgentPanel'))

export type PanelGroup = 'top' | 'bottom'

// What every panel receives from the app
export interface PanelProps {
  providerId: string // source of the symbol currently on the chart
  symbol: string // symbol currently on the chart
  timeframe: Timeframe // timeframe of the chart
  indicators: IndicatorsApi | null // indicators of the active chart (scripts, inputs); null until the chart is up
  logScale?: boolean // the price axis of the active chart is logarithmic
  profileId: string | null // changes when the user switches profile (panels reload their data)
  openSymbol: (providerId: string, symbol: string) => void // shows a symbol on the chart
  openInTab: (providerId: string, symbol: string, chartType?: string) => void // same, in a new tab of the window
  headerSlot?: HTMLElement | null // empty spot in the title bar of the pane, after the title (a panel can portal tabs or buttons into it)
}

export interface PanelDef {
  id: string // saved in the profile (activePanel): never rename an existing id
  icon: ComponentType // an SVG of components/Icons.tsx (characters looked different on Android)
  titleKey: TextKey
  group: PanelGroup // 'top' = upper block of the sidebar, 'bottom' = lower block
  sepAfter?: boolean // draws a rule under this button, to separate two families of panels
  component?: ComponentType<PanelProps> // content of the pane; without it the pane shows "Coming soon"
  offSidebar?: boolean // opened another way (the AI agent: its button at the bottom of the drawing toolbar)
  desktopOnly?: boolean // not in the web client
}

// To add a feature: one line here (+ a TextKey in i18n.ts). Order = order on the sidebar.
// Five families, each closed by a rule (sepAfter): what I follow, the symbol on the chart (top block), then the
// workshop (build, test, practice, write down) and the whole market, and learning (bottom block).
const ALL_PANELS: PanelDef[] = [
  // Follow: lists of symbols
  {
    id: 'watchlists',
    icon: BookmarkIcon,
    titleKey: 'panelWatchlists',
    group: 'top',
    component: WatchlistPanel
  },
  {
    id: 'alerts',
    icon: BellIcon,
    titleKey: 'panelAlerts',
    group: 'top',
    component: AlertsPanel
  },
  {
    id: 'hot',
    icon: FlameIcon,
    titleKey: 'panelHot',
    group: 'top',
    component: HotPanel,
    sepAfter: true
  },
  // The symbol on the chart
  {
    id: 'objectTree',
    icon: TreeIcon,
    titleKey: 'panelObjectTree',
    group: 'top',
    component: ObjectTreePanel
  },
  {
    id: 'options',
    icon: ChainIcon,
    titleKey: 'panelOptions',
    group: 'top',
    component: OptionsPanel
  },
  {
    id: 'mtf',
    icon: MtfIcon,
    titleKey: 'panelMtf',
    group: 'top',
    component: MtfPanel,
    sepAfter: true
  },
  // Workshop: write a script, test it, practice it, write it down
  {
    id: 'pine',
    icon: PineIcon,
    titleKey: 'panelPine',
    group: 'bottom',
    component: PineEditorPanel
  },
  {
    id: 'strategy',
    icon: GearIcon,
    titleKey: 'panelStrategy',
    group: 'bottom',
    component: StrategyPanel
  },
  {
    id: 'harmonics', // kept from its first name (Harmonics backtest): saved in the profiles
    icon: HarmonicsIcon,
    titleKey: 'panelPatterns',
    group: 'bottom',
    component: PatternsPanel
  },
  {
    id: 'paper',
    icon: DollarIcon,
    titleKey: 'panelPaper',
    group: 'bottom',
    component: PaperPanel
  },
  {
    id: 'notes',
    icon: PenIcon,
    titleKey: 'panelJournal',
    group: 'bottom',
    component: JournalPanel,
    sepAfter: true
  }, // id kept ('notes'): it is saved in the profiles
  // Market: discovery and context
  {
    id: 'screener',
    icon: TargetIcon,
    titleKey: 'panelScreener',
    group: 'bottom',
    component: ScreenerPanel
  },
  {
    id: 'calendar',
    icon: CalendarIcon,
    titleKey: 'panelCalendar',
    group: 'bottom',
    component: CalendarPanel
  },
  // crossing curves: the yield curve and its spreads
  {
    id: 'macro',
    icon: TrendIcon,
    titleKey: 'panelMacro',
    group: 'bottom',
    component: MacroPanel
  },
  {
    id: 'bitcoin',
    icon: BitcoinIcon,
    titleKey: 'panelOnchain',
    group: 'bottom',
    component: OnchainPanel,
    sepAfter: true
  },
  // Learn
  {
    id: 'education',
    icon: BookIcon,
    titleKey: 'panelEducation',
    group: 'bottom',
    component: EducationPanel
  },
  {
    id: 'agent',
    icon: AgentIcon,
    titleKey: 'panelAgent',
    group: 'bottom',
    component: AgentPanel,
    offSidebar: true,
    desktopOnly: true
  }
]

export const PANELS = ALL_PANELS.filter((p) => !EDITION.hiddenPanels.includes(p.id))

// The panels listed on the sidebar (and the phone bar), in order
export const SIDEBAR_PANELS: PanelDef[] = PANELS.filter((p) => !p.offSidebar)

export function panelById(id: string | null): PanelDef | null {
  return PANELS.find((p) => p.id === id) ?? null
}
