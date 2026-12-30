// On iOS, Home/Trips/Flights/Explore/Compare are the 5 primary tabs while Insights, Watch, Deals and
// Holiday dates open from the rail's secondary shortcut group; on Android all tabs live in the rail.
const IOS = process.env.EXPO_OS === 'ios';

export const routes = {
  /** Android: the bar's own Map. iPhone and iPad: over the page you are on, with the bar still there */
  mapPath: IOS ? '/map' : '/hotel-map',
  /** from a page outside the bar (a hotel, Awards, a widget): the map lands in Explore, where hotels are looked for */
  mapFromPage: IOS ? '/(tabs)/(explore)/map' : '/hotel-map',
  map: (scope?: string) => `${IOS ? '/map' : '/hotel-map'}${scope ? `?scope=${scope}` : ''}`,
  /** Flights in the bar (Android: the page its bar opens); with a flight, that flight's page (each tap counts, so the same one opens again) */
  flights: (leg?: { carrier?: string; date?: string }) => (leg?.carrier ? `${IOS ? '/my-flights' : '/flights'}?carrier=${encodeURIComponent(leg.carrier)}&date=${leg.date || ''}&tap=${Date.now()}` : IOS ? '/my-flights' : '/flights'),
  trips: () => '/my-trips',
  holidays: () => (IOS ? '/holiday-dates' : '/holidays'),
  insights: () => (IOS ? '/guest-insights' : '/insights'),
  deals: () => (IOS ? '/offers' : '/deals'),
  watch: () => (IOS ? '/videos' : '/watch'),
};
