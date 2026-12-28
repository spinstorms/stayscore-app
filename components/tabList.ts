import type { FloatingTab } from './FloatingTabBar';

// Standardize folded phones & iPhone Duo primary rail to the exact same 5 core tabs:
// Home, Trips, Explore, Map, Compare.
// Insights, Watch, Deals, and Holidays sit in the secondary shortcut rail (wideOnly on Android, RailShortcuts on iOS).
// md: Google's own Material icon for the tab, drawn on Android so its bar matches the Pixel's system apps (Oliver 22 Dec:
// "use the exact same icons that they actually use"); the iPhone uses Apple's SF Symbols in the NativeTabs below
export const TABS: FloatingTab[] = [
  { name: '(trip)', label: 'Home', ion: 'home-outline', ionOn: 'home', md: 'home' },
  { name: '(trips)', label: 'Trips', ion: 'briefcase-outline', ionOn: 'briefcase', md: 'work' },
  { name: '(explore)', label: 'Explore', ion: 'search-outline', ionOn: 'search', md: 'search' },
  { name: '(map)', label: 'Map', ion: 'map-outline', ionOn: 'map', md: 'map' },
  { name: '(compare)', label: 'Compare', ion: 'git-compare-outline', ionOn: 'git-compare', md: 'compare-arrows' },
  { name: '(insights)', label: 'Insights', ion: 'stats-chart-outline', ionOn: 'stats-chart', md: 'insights', wideOnly: true },
  { name: '(watch)', label: 'Watch', ion: 'play-circle-outline', ionOn: 'play-circle', md: 'play-circle', wideOnly: true },
  { name: '(deals)', label: 'Deals', ion: 'pricetag-outline', ionOn: 'pricetag', md: 'sell', wideOnly: true },
  { name: '(holidays)', label: 'Holidays', ion: 'gift-outline', ionOn: 'gift', md: 'redeem', wideOnly: true },
];
