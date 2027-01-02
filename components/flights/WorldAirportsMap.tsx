import React from 'react';
import type { Pin } from '../../lib/airportPins';

export interface Way { a: Pin; b: Pin; color: string }
export interface WorldAirportsMapProps { pins: Pin[]; /** what a plate says beside the code when there is room ("84.5m") */ tell?: Record<string, string>; /** nonstop routes, each in its airline's colour */ ways?: readonly Way[]; /** the main airports of the airline shown: the globe turns to the first */ hubs?: readonly string[]; picked?: string | null; onPick?: (code: string | null) => void; /** a picture on Home: nothing on it moves */ still?: boolean; /** how much of the foot is under a panel */ covered?: number; /** how much of its left side is under the menu */ beside?: number; /** Apple's map reaches this far past the right of the screen, and a page lies over as much on its left */ /** iPhone: how much of its foot a card covers while the map runs on behind it */ under?: number; /** near the ground (true), the whole globe (false), or between */ onClose?: (near: boolean | null) => void; past?: number }

/** the world's airports: a live map, in the apps only */
export default function WorldAirportsMap(_: WorldAirportsMapProps) { return null; }
