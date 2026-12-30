import { Redirect, useLocalSearchParams } from 'expo-router';
import React from 'react';
import WorldMap from '../../../components/map/WorldMap';

/**
 * iPhone and iPad: the map opens inside the tab you are in, so the bar and its Home button stay on the screen, and Back goes
 * to where you were (Oliver, 30 Dec 2026: Flights took its place in the bar). Android's bar has room for both, so the map is a
 * tab there, at /hotel-map; an old /map link goes to it.
 */
export default function MapPage() {
  const params = useLocalSearchParams();
  if (process.env.EXPO_OS === 'ios') return <WorldMap />;
  return <Redirect href={{ pathname: '/hotel-map', params } as never} />;
}
