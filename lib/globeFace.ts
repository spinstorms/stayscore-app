import type { Pin } from './airportPins';
import { alongGC } from './flightPath';

/** where the globe faces: the middle of one route alone, so both its ends show, else close to the airport. Apple's globe comes much closer near a pole and
 *  breaks the line, so there it stays away from them; our own one on Android has no such trouble */
export function facing(p: Pin | undefined, pins: readonly Pin[], poles = false): { latitude: number; longitude: number } {
  if (!p) return { latitude: 24, longitude: 50 };
  const mid = pins.length === 2 ? alongGC(pins[0], pins[1], 0.5) : null;
  if (mid && poles) return { latitude: mid.lat, longitude: mid.lng };
  return mid && Math.abs(mid.lat) < 50 ? { latitude: mid.lat * 0.75, longitude: mid.lng } : { latitude: p.lat * 0.6, longitude: p.lng };
}
