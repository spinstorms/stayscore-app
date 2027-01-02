import React from 'react';
import type { Pin } from '../../lib/airportPins';

export interface Way { a: Pin; b: Pin; color: string }
export interface WorldAirportsMapProps { pins: Pin[]; /** what a plate says beside the code when there is room ("84.5m") */ tell?: Record<string, string>; /** nonstop routes, each in its airline's colour */ ways?: readonly Way[]; /** the main airports of the airline shown: the globe turns to the first */ hubs?: readonly string[]; picked?: string | null; onPick?: (code: string | null) => void; /** a picture on Home: nothing on it moves */ still?: boolean; /** how much of the foot is under a panel */ covered?: number; /** how much of its left side is under the menu */ beside?: number }

/** the world's airports: a live map, in the apps only */
export default function WorldAirportsMap(_: WorldAirportsMapProps) { return null; }
