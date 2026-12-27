import { t as tx } from '../lib/i18n';
import { Stack, useLocalSearchParams } from 'expo-router';
import React from 'react';
import FlightsScreen from '../components/FlightsScreen';
import { withSimple } from '../components/SimplePages';
import { SimpleFlights } from '../components/SimplePagesMore';
import { noWatchHeader } from '../components/WatchHeader';
import { useThemeColors } from '../lib/theme';


/** Flights: every flight in your trips, Flighty-style (Oliver 13 Dec). Opened from the trip planner's plane button
 *  and from Home when a flight is coming up. */
function FlightsRoute() {
  const { isDark } = useThemeColors();
  // from the trip planner: open this flight's card (?carrier=TG917&date=2027-07-09)
  const { add, hotels, carrier, date, tab, history, f, a, b, t, u } = useLocalSearchParams<{ /** open the Add a flight sheet */ add?: string; /** open the hotel passport straight away */ hotels?: string; /** a shared flight (lib/flightLink.ts) */ f?: string; a?: string; b?: string; t?: string; u?: string; history?: string; carrier?: string; date?: string; tab?: string }>();
  return (
    <>
      {/* iPhone: a see-through bar like the trip planner's, so its Back button and rail buttons float over the map
          (Oliver 14 Dec: "make it look the same as the trip planner") */}
      <Stack.Screen
        options={
          process.env.EXPO_OS === 'ios'
            ? { ...noWatchHeader, headerShown: true, headerTransparent: true, headerStyle: { backgroundColor: 'transparent' }, scrollEdgeEffects: { top: 'hidden' }, title: '', headerBackTitle: tx('Back'), headerTintColor: '#FFFFFF', headerShadowVisible: false, contentStyle: { backgroundColor: '#000' } }
            : { headerShown: false, contentStyle: { backgroundColor: isDark ? '#14110F' : '#FAF6F0' } }
        }
      />
      <FlightsScreen openAdd={add === '1'} openHotels={hotels === '1'} openShared={f ? { f, a, b, t, u } : undefined} openHistory={history} openCarrier={carrier} openDate={date} openTab={tab === 'passport' || tab === 'family' ? tab : undefined} />
    </>
  );
}

// a link that names a flight, a tab or a file wants the full page
export default withSimple('flights', FlightsRoute, SimpleFlights, (p) => [p.add, p.hotels, p.carrier, p.date, p.tab, p.history, p.f].filter(Boolean).join('|'), true);
