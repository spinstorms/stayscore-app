// @ts-ignore node's test runner needs the .ts ending
import { makeCountryAt } from './countryAt.ts';
// @ts-ignore node's test runner needs the .ts ending
import { COUNTRY_SHAPES } from './countryShapes.ts';

/**
 * What a plane is flying over: the country under it, or the sea (Oliver, 27 Dec 2026: "it would be fun to state where
 * the plane is over when you check"). Worked out on the phone. Only ever asked about a place the plane was really heard.
 */
// [south, north, west, east]: water only, as land is looked up first. Small seas before the oceans they open into
const SEAS: [string, number, number, number, number][] = [
  ['the Caspian Sea', 36, 47.5, 46, 55],
  ['the Black Sea', 40.8, 47, 27.5, 42],
  ['the Red Sea', 12.8, 30, 32.4, 43.6],
  ['the Gulf', 23.8, 30.6, 47.5, 56.4],
  ['the Baltic Sea', 53.4, 66, 12.5, 30.5],
  ['the English Channel', 48.6, 51, -5, 1.6],
  ['the North Sea', 51, 61, -2, 9],
  ['the Mediterranean', 30, 41.5, -5.5, 36.5],
  ['the Mediterranean', 41.5, 46, 3, 20],
  ['the Arabian Sea', 6, 25.5, 56.4, 77],
  ['the Bay of Bengal', 6, 22.8, 80, 93],
  ['the Andaman Sea', 6, 17, 93, 98.9],
  ['the South China Sea', 2, 22.5, 105, 120],
  ['the Caribbean', 9, 21.5, -87, -61.5],
  ['the Gulf of Mexico', 21.5, 30.5, -98, -82],
  ['the Tasman Sea', -46, -29, 149, 173],
  ['the Arctic Ocean', 72, 90, -180, 180],
  ['the Atlantic', -60, 72, -70, -5.5],
  ['the Atlantic', -60, 5, -5.5, 18],
  ['the Atlantic', 30.5, 46, -81.5, -70],
  ['the Indian Ocean', -60, 6, 20, 98],
  ['the Indian Ocean', -60, -10.5, 98, 129],
  ['the Pacific', -60, 60, 142, 180],
  ['the Pacific', -60, 60, -180, -118],
  ['the Pacific', -60, 8, -118, -77],
];
let country: ReturnType<typeof makeCountryAt> | null = null;

export function planeOver(lat: number, lng: number): { iso: string } | { sea: string } {
  const x = ((((lng + 180) % 360) + 360) % 360) - 180;
  const iso = (country ??= makeCountryAt(COUNTRY_SHAPES))(lat, x);
  if (iso) return { iso };
  return { sea: SEAS.find(([, s, n, w, e]) => lat >= s && lat <= n && x >= w && x <= e)?.[0] ?? 'the sea' };
}

/** "over the United Arab Emirates": country names that take "the" in English */
const THE = ['US', 'GB', 'AE', 'NL', 'PH', 'MV', 'BS', 'CF', 'DO', 'CD', 'CG', 'SB', 'MH', 'SC', 'KM', 'GM'];
/** the place as it goes in a sentence. `say` translates, `name` gives a country's English name */
export function placeName(at: { lat: number; lng: number }, say: (s: string) => string, name: (iso: string) => string): string {
  const o = planeOver(at.lat, at.lng);
  if ('sea' in o) return say(o.sea);
  const en = name(o.iso), said = say(en);
  return said === en && THE.includes(o.iso) ? `the ${said}` : said;
}
/** the countries under the line flown so far, in order, each once. One heard at a single point is a corner clipped */
export function countriesUnder(trail: [number, number][]): string[] {
  const seen = new Map<string, number>();
  for (const [lat, lng] of trail) {
    const o = planeOver(lat, lng);
    if ('iso' in o) seen.set(o.iso, (seen.get(o.iso) ?? 0) + 1);
  }
  return [...seen.keys()].filter((c) => (seen.get(c) as number) > 1 || trail.length < 12);
}
/** how much the wind slows the plane (more than 0) or pushes it along (less), in km/h */
export function windOnNose(from: number, kmh: number, track: number): number {
  return Math.round(kmh * Math.cos(((from - track) * Math.PI) / 180));
}
export function compassWords(deg: number): string {
  return ['North', 'North east', 'East', 'South east', 'South', 'South west', 'West', 'North west'][Math.round((((deg % 360) + 360) % 360) / 45) % 8];
}
