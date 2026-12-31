import React from 'react';
import type { FlightItem } from './FlightsScreen';

/** Passport globe: native only (live map). Nothing on the web. */
export default function PassportGlobe(_: { flights: FlightItem[]; dark: boolean; height?: number; edge?: boolean; covered?: number; beside?: number; onNear?: (near: boolean) => void; onTap?: () => void; onFreeCorner?: (side: 'left' | 'right') => void }) {
  return null;
}
