import type { Hotel } from './types';

/**
 * Searching for a country shows hotels in that country only, in every search in the app (Oliver 10 Dec: "Iceland"
 * brought up Maldives and Indonesia hotels whose write-ups mentioned Iceland, or matched by the typo-tolerant fallback).
 *
 * splitCountry("iceland spa") → { country: "iceland", rest: "spa" }. A hotel is in the country when its country is
 * that country (UAE = United Arab Emirates, USA = United States, …) or its location names it as a whole word.
 * "Georgia" is left to the normal search, since it is also a US state.
 */

const norm = (x?: string | null) =>
  String(x || '')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();

/** Other names for a country → the name the hotel data uses most. */
const ALIASES: Record<string, string> = {
  usa: 'united states',
  us: 'united states',
  america: 'united states',
  'united states of america': 'united states',
  uae: 'united arab emirates',
  emirates: 'united arab emirates',
  uk: 'united kingdom',
  britain: 'united kingdom',
  'great britain': 'united kingdom',
  england: 'united kingdom',
  scotland: 'united kingdom',
  wales: 'united kingdom',
  'northern ireland': 'united kingdom',
  holland: 'netherlands',
  'the netherlands': 'netherlands',
  turkiye: 'turkey',
  'the maldives': 'maldives',
  'the bahamas': 'bahamas',
  'st barts': 'saint barthelemy',
  'st barths': 'saint barthelemy',
  'st barth': 'saint barthelemy',
  'saint barths': 'saint barthelemy',
  'st lucia': 'saint lucia',
  'turks and caicos': 'turks and caicos islands',
  'turks caicos': 'turks and caicos islands',
  'czechia': 'czech republic',
  korea: 'south korea',
};

/** words that don't change what a place search means ("hotels in Iceland", "luxury resorts Japan") */
/** names that are also a US state or a common word: left to the normal search, which already handles states */
const AMBIGUOUS = new Set(['georgia', 'jordan', 'chile', 'turkey', 'us']);
const FILLER = new Set(['hotel', 'hotels', 'resort', 'resorts', 'in', 'luxury', 'best', 'the', 'stay', 'stays', 'villa', 'villas']);

export const canonicalCountry = (c?: string | null) => {
  const n = norm(c);
  return ALIASES[n] || n;
};

let cacheFor: Hotel[] | null = null;
let cacheNames: string[] = [];

/** every way a country in the data can be typed, longest first so "south africa" wins over "africa" */
function countryNames(hotels: Hotel[]): string[] {
  if (cacheFor === hotels) return cacheNames;
  const set = new Set<string>();
  for (const h of hotels) {
    const n = norm(h.country);
    if (n) set.add(n);
  }
  for (const [alias, real] of Object.entries(ALIASES)) if (set.has(real) || [...set].some((s) => canonicalCountry(s) === real)) set.add(alias);
  cacheFor = hotels;
  cacheNames = [...set].sort((a, b) => b.length - a.length);
  return cacheNames;
}

/** The country a search names, if any, and the rest of the search ("" when it was only the country). */
export function splitCountry(search: string, hotels: Hotel[]): { country: string | null; rest: string } {
  const q = ` ${norm(search)} `;
  if (q.trim().length < 2) return { country: null, rest: search };
  for (const name of countryNames(hotels)) {
    // "us", "turkey" and the like are only a country when typed alone, never inside "spa near us" or "turkey dinner"
    if ((name.length < 3 || AMBIGUOUS.has(name)) && q.trim() !== name) continue;
    if (name === 'georgia') continue;
    if (q.includes(` ${name} `)) {
      const rest = q
        .replace(` ${name} `, ' ')
        .split(' ')
        .filter((w) => w && !FILLER.has(w))
        .join(' ');
      return { country: canonicalCountry(name), rest };
    }
  }
  return { country: null, rest: search };
}

export function inCountry(h: Hotel, country: string): boolean {
  if (canonicalCountry(h.country) === country) return true;
  // a US state or region with the same name ("Georgia") still counts when the location says so
  return ` ${norm(h.location)} `.includes(` ${country} `);
}

/** Filter for a search box: keeps hotels in the named country only, and returns what is left to match. */
export function countryFilter(search: string, hotels: Hotel[]): { keep: (h: Hotel) => boolean; rest: string; country: string | null } {
  const { country, rest } = splitCountry(search, hotels);
  return country ? { keep: (h) => inCountry(h, country), rest, country } : { keep: () => true, rest: search, country: null };
}
