import { Stack, useLocalSearchParams } from 'expo-router';
import React from 'react';
import FlightsScreen from '../components/FlightsScreen';
import { useThemeColors } from '../lib/theme';


/** Flights: every flight in your trips, Flighty-style (Oliver 13 Dec). Opened from the trip planner's plane button
 *  and from Home when a flight is coming up. */
export default function FlightsRoute() {
  const { isDark } = useThemeColors();
  // from the trip planner: open this flight's card (?carrier=TG917&date=2027-07-09)
  const { hotels, carrier, date, tab, history, f, a, b, t, u } = useLocalSearchParams<{ /** open the hotel passport straight away */ hotels?: string; /** a shared flight (lib/flightLink.ts) */ f?: string; a?: string; b?: string; t?: string; u?: string; history?: string; carrier?: string; date?: string; tab?: string }>();
  return (
    <>
      {/* iPhone: a see-through bar like the trip planner's, so its Back button and rail buttons float over the map
          (Oliver 14 Dec: "make it look the same as the trip planner") */}
      <Stack.Screen
        options={
          process.env.EXPO_OS === 'ios'
            ? { headerShown: true, headerTransparent: true, headerStyle: { backgroundColor: 'transparent' }, scrollEdgeEffects: { top: 'hidden' }, title: '', headerBackTitle: 'Back', headerTintColor: '#FFFFFF', headerShadowVisible: false, contentStyle: { backgroundColor: '#000' } }
            : { headerShown: false, contentStyle: { backgroundColor: isDark ? '#14110F' : '#FAF6F0' } }
        }
      />
      <FlightsScreen openHotels={hotels === '1'} openShared={f ? { f, a, b, t, u } : undefined} openHistory={history} openCarrier={carrier} openDate={date} openTab={tab === 'passport' || tab === 'family' ? tab : undefined} />
    </>
  );
}
