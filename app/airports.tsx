import { useLocalSearchParams } from 'expo-router';
import React from 'react';
import WorldAirportsScreen from '../components/flights/WorldAirportsScreen';

/** the world's airlines and airports on a globe; a link to another airline or airport while it is open starts it there */
export default function Airports() {
  const { code, airline, way } = useLocalSearchParams<{ code?: string; airline?: string; way?: string }>();
  return <WorldAirportsScreen key={`${code ?? ''}${airline ?? ''}${way ?? ''}`} />;
}
