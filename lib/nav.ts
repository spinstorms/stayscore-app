// On iOS, Home/Trips/Explore/Map/Compare are the 5 primary tabs while Insights, Watch, Deals and
// Holiday dates open from the rail's secondary shortcut group; on Android all tabs live in the rail.
const IOS = process.env.EXPO_OS === 'ios';

export const routes = {
  map: (scope?: string) => `/map${scope ? `?scope=${scope}` : ''}`,
  trips: () => '/my-trips',
  holidays: () => (IOS ? '/holiday-dates' : '/holidays'),
  insights: () => (IOS ? '/guest-insights' : '/insights'),
  deals: () => (IOS ? '/offers' : '/deals'),
  watch: () => (IOS ? '/videos' : '/watch'),
};
