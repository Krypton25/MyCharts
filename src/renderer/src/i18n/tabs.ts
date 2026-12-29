// Title bar: chart tabs, tab bars, tab title options, symbol logos
export const tabs = {
  tabsScrollLeft: 'Scroll the tabs to the left',
  tabsScrollRight: 'Scroll the tabs to the right',
  tabBarsLabel: 'Tabs',
  tabBarsTip: 'Tab bars: switch to another set of tabs (open: {name})',
  tabBarsTitle: 'Tab bars',
  tabBarsNote:
    'Each bar keeps its own tabs. Click to open, right-click or long press to rename. Up to {n} bars.',
  tabBarDefault: 'Default',
  tabBarCellTip: 'Click to open, right-click or long press to rename',
  tabBarAdd: 'New tab bar',
  tabBarNamePlaceholder: 'Name',
  tabBarRemove: 'Delete',
  tabDuplicate: 'Duplicate',
  tabMenuTip: 'Right-click or long press for the menu',
  tabBarResize: 'Drag to resize the tabs, double-click for the usual size',
  tabSettings: 'Settings',
  topBarSettings: 'Top bar',
  topBarCompact: 'Compact',
  topBarFull: 'Full',
  topBarNote:
    'Compact: icons only, and tabs without price or change. Full: the Indicators and Templates buttons show their name, the tabs what is chosen in Tab title. A phone is always compact.',
  tabTitleSettings: 'Tab title',
  tabTitleLogo: 'Symbol logo',
  tabTitleTicker: 'Ticker',
  tabTitlePrice: 'Last price',
  tabTitleChange: 'Daily price change %',
  tabTitleNote:
    'Price and change: with the full top bar only. Change against the previous daily close. Prices follow the refresh rate of the active chart, every 15 s at the fastest; with Live off they stay as they are.',
  logoSettingsTitle: 'Symbol logos',
  logoInWatchlist: 'Logo left of the ticker in the watchlists',
  logoCredit: 'Logos by AllInvestView',
  tabBarRemoveAsk: 'Delete the tab bar "{name}" and its tabs?'
} as const
