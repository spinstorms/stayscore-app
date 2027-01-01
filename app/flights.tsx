import { t as tx } from '../lib/i18n';
import { Stack, useLocalSearchParams } from 'expo-router';
import React from 'react';
import { Platform } from 'react-native';
import FlightsScreen from '../components/FlightsScreen';
import { withSimple } from '../components/SimplePages';
import { SimpleFlights } from '../components/SimplePagesMore';
import { useThemeColors } from '../lib/theme';

const IOS = Platform.OS === 'ios';

/** Flights: every flight in your trips, Flighty-style (Oliver 13 Dec). Opened from the trip planner's plane button
 *  and from Home when a flight is coming up. */
function FlightsRoute() {
  const { colors } = useThemeColors();
  // from the trip planner: open this flight's card (?carrier=TG917&date=2027-07-09)
  const { add, hotels, carrier, date, tab, history, f, a, b, t, u, tap } = useLocalSearchParams<{ /** each tap on a flight's card or notification */ tap?: string; /** open the Add a flight sheet */ add?: string; /** open the hotel passport straight away */ hotels?: string; /** a shared flight (lib/flightLink.ts) */ f?: string; a?: string; b?: string; t?: string; u?: string; history?: string; carrier?: string; date?: string; tab?: string }>();
  return (
    <>
      {/* the page's own colour, cream by day and dark at night (Oliver, 27 Dec 2026). iPhone and iPad: a see-through bar, so its
          buttons can also float over a flight's own map. What changes with an open flight (the bar's ink, whether it shows)
          is set by components/FlightsScreen.tsx, and the title, tabs and Watch by FullTop */}
      <Stack.Screen
        options={{
          title: '',
          headerBackTitle: tx('Back'),
          headerTransparent: IOS,
          headerStyle: { backgroundColor: IOS ? 'transparent' : colors.sand },
          headerShadowVisible: false,
          contentStyle: { backgroundColor: colors.sand },
          ...(IOS ? { scrollEdgeEffects: { top: 'hidden' as const } } : { headerTintColor: colors.inkPrimary }),
        }}
      />
      <FlightsScreen key={add === '1' && f ? `add ${f}` : 'flights'} openAdd={add === '1'} openNumber={add === '1' ? f : undefined} openHotels={hotels === '1'} openShared={f && add !== '1' ? { f, a, b, t, u } : undefined} openHistory={history} openCarrier={carrier} openDate={date} openTap={tap} openTab={tab === 'passport' || tab === 'family' || tab === 'map' ? tab : undefined} openList={tab === 'list'} />
    </>
  );
}

/** the full page's title and bar must not stay behind on Quick view */
function QuickFlights() {
  return (
    <>
      <Stack.Screen options={{ headerTitle: undefined, headerTitleStyle: undefined, scrollEdgeEffects: undefined }} />
      <SimpleFlights />
    </>
  );
}

// a link that names a flight, a tab or a file wants the full page
export default withSimple('flights', FlightsRoute, QuickFlights, (p) => [p.add, p.hotels, p.carrier, p.date, p.tab, p.history, p.f, p.tap].filter(Boolean).join('|'), true);
