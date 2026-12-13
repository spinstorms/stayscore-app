import { Stack } from 'expo-router';
import React from 'react';
import FlightsScreen from '../components/FlightsScreen';

/** Flights: every flight in your trips, Flighty-style (Oliver 13 Dec). Opened from the trip planner's plane button
 *  and from Home when a flight is coming up. */
export default function FlightsRoute() {
  return (
    <>
      <Stack.Screen options={{ headerShown: false, contentStyle: { backgroundColor: '#0B0A09' } }} />
      <FlightsScreen />
    </>
  );
}
