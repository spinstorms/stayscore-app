import React, { useState } from 'react';
import { Platform } from 'react-native';
import SpinGlobe from './SpinGlobe';
import WorldAirportsAtlas from './WorldAirportsAtlas';
import type { WorldAirportsMapProps } from './WorldAirportsMap';

// a phone that cannot draw our globe has Google's map for the rest of this visit
let cannot = false;

/** Apple's satellite globe on iPhone and iPad, our own one on Android, where Google's map stays flat and too close */
export default function WorldAirportsMap(p: WorldAirportsMapProps) {
  const [flat, setFlat] = useState(cannot);
  return Platform.OS === 'ios' || flat ? <WorldAirportsAtlas {...p} /> : <SpinGlobe {...p} onCannot={() => { cannot = true; setFlat(true); }} />;
}
