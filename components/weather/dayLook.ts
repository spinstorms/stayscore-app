import type { DayWx } from '../../lib/packing';
import type { Ionicons } from '../../lib/SystemIcon';
import { skyIcon } from '../trips/TripWeatherCard';

export type SkyName = keyof typeof Ionicons.glyphMap;

/** a day's picture on its colour, by the same steps as lib/weatherColours.ts: never a sun on a day the colour calls rainy, and a cloud
 *  beside the sun where a few showers are usual */
export function dayIcon(d: Pick<DayWx, 'code' | 'rain' | 'typical'>): SkyName {
  const icon = skyIcon(d);
  if (d.rain >= 50 && (icon === 'sunny' || icon === 'partly-sunny')) return 'rainy';
  return d.typical && d.rain >= 20 && icon === 'sunny' ? 'partly-sunny' : icon;
}

/** a usual month's picture, by the same steps as its colour */
export const monthIcon = (high: number, mm: number): SkyName => (mm >= 80 ? (high <= 1 ? 'snow' : 'rainy') : mm >= 30 ? 'partly-sunny' : 'sunny');

let start: { key: string; at: number } | null = null;
/** the weather page opened from one stop's card shows that stop first */
export const startWeatherAt = (key: string) => { start = { key, at: Date.now() }; };
/** which stop was tapped, if the page was opened by that tap just now */
export const weatherStart = (keys: string[]): number => (start && Date.now() - start.at < 3000 ? Math.max(0, keys.indexOf(start.key)) : 0);
