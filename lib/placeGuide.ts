import AsyncStorage from '@react-native-async-storage/async-storage';
import { useEffect, useState } from 'react';
import { knownSights, type AroundPlace } from './aroundYou';
import { weatherAround, type AroundWeather } from './aroundExtras';
import { airportByCode, airportCountry, airportTimeZone } from './airports';
import { arrivalPhoto } from './arrivalPhotos';
import { cityPhoto, countryPhoto } from './countryPhotos';
import { getLanguage } from './i18n';
import { airportTown } from './legSlots';
import { kmBetween } from './planeMath';
import DATA from './place-facts.json';
import { countryName } from './regionFlags';

/**
 * What to expect in a place you can fly to (Oliver, 2 Jan 2027: "what's the weather like? ... what's the language spoken there? ... What are interesting
 * things to see around there?", and then "basically any city you tap on"). Languages, money and the side they drive on are in the app
 * (scripts/place-facts.mjs, names from the standard tables). Weather comes from Open-Meteo and sights from Wikipedia, free, asked by the phone itself
 * when the page is opened and kept on it. Nothing is asked of our own server.
 */
const D = DATA as unknown as { country: Record<string, [string, string]>; left: string; hello: Record<string, string>; lang: Record<string, string[]>; money: Record<string, string[]>; order: string[] };
const LEFT = new Set(D.left.split(' '));
const nameIn = (list?: string[]) => { const n = list?.[Math.max(0, D.order.indexOf(getLanguage()))] ?? ''; return n.charAt(0).toLocaleUpperCase() + n.slice(1); };

export interface Place { code: string; town: string; iso: string; country: string; airport: string; lat: number; lng: number; zone: string | null }
export function placeAt(code?: string | null): Place | null {
  const a = airportByCode(code);
  if (!a) return null;
  const iso = airportCountry(a.code) ?? '';
  return { code: a.code, town: airportTown(a.code) || a.code, iso, country: iso ? countryName(iso) : '', airport: a.name, lat: a.lat, lng: a.lng, zone: airportTimeZone(a.code) };
}
export interface PlaceFacts { languages: string[]; hello: string | null; money: string[]; /** its first money, as banks write it: THB */ coin: string; left: boolean }
export function placeFacts(iso: string): PlaceFacts | null {
  const c = D.country[iso];
  if (!c) return null;
  const l = c[0].split(',');
  return { languages: l.map((x) => nameIn(D.lang[x])).filter(Boolean), hello: D.hello[l[0]] ?? null, money: c[1].split(',').map((x) => nameIn(D.money[x])).filter(Boolean), coin: c[1].split(',')[0], left: LEFT.has(iso) };
}

/** each month as it usually is: the afternoon, the night, and the rain in the month */
export interface YearWeather { high: number[]; low: number[]; rain: number[] }
/** three whole years of days, put together by month; null when a month is missing */
export function monthsOf(d?: { time?: string[]; temperature_2m_max?: (number | null)[]; temperature_2m_min?: (number | null)[]; precipitation_sum?: (number | null)[] }): YearWeather | null {
  if (!d?.time?.length) return null;
  const sum = Array.from({ length: 12 }, () => ({ h: 0, l: 0, r: 0, n: 0, days: new Set<string>() }));
  d.time.forEach((day, i) => {
    const h = d.temperature_2m_max?.[i], l = d.temperature_2m_min?.[i], m = sum[Number(day.slice(5, 7)) - 1];
    if (h == null || l == null || !m) return;
    m.h += h; m.l += l; m.r += d.precipitation_sum?.[i] ?? 0; m.n += 1; m.days.add(day.slice(0, 4));
  });
  if (sum.some((m) => m.n < 20)) return null;
  return { high: sum.map((m) => Math.round(m.h / m.n)), low: sum.map((m) => Math.round(m.l / m.n)), rain: sum.map((m) => Math.round(m.r / m.days.size)) };
}
/** warm and mostly dry; nothing where no month is, never a guess */
/** dry for the place itself: New York has rain in every month and only June was left */
export const pleasantMonths = (y: YearWeather): number[] => { const wet = Math.min(150, Math.max(90, y.rain.reduce((a, b) => a + b, 0) / 12 + 10)), good = y.high.flatMap((h, m) => (h >= 20 && h <= 33 && y.rain[m] <= wet ? [m] : [])); return good.length > 9 ? [] : good; };

const KEY = 'stayodds_place_year_v1';
const held = new Map<string, YearWeather>();
async function yearAt(lat: number, lng: number): Promise<YearWeather | null> {
  const cell = `${lat.toFixed(1)},${lng.toFixed(1)}`;
  const got = held.get(cell);
  if (got) return got;
  let all: Record<string, YearWeather> = {};
  try { all = JSON.parse((await AsyncStorage.getItem(KEY)) || '{}'); } catch { /* fine */ }
  if (!all[cell]) {
    const to = new Date().getFullYear() - 1;
    // the year just over may not be in the archive yet on New Year's Day: two months back is safe
    const last = new Date().getMonth() < 1 ? to - 1 : to;
    const r = await fetch(`https://archive-api.open-meteo.com/v1/archive?latitude=${lat.toFixed(2)}&longitude=${lng.toFixed(2)}&start_date=${last - 2}-01-01&end_date=${last}-12-31&daily=temperature_2m_max,temperature_2m_min,precipitation_sum&timezone=auto`);
    const v = r.ok ? monthsOf((await r.json())?.daily) : null;
    if (!v) return null;
    const keys = Object.keys(all);
    if (keys.length > 80) for (const k of keys.slice(0, 30)) delete all[k];
    all[cell] = v;
    await AsyncStorage.setItem(KEY, JSON.stringify(all)).catch(() => undefined);
  }
  held.set(cell, all[cell]);
  return all[cell];
}

/** a thing looked up for one place: never the last place's answer under the next one's name */
function useFor<T>(key: string | null, ask: () => Promise<T | null>): /** undefined: still asking */ T | null | undefined {
  const [got, setGot] = useState<{ key: string; v: T | null } | null>(null);
  useEffect(() => {
    if (!key) return undefined;
    let on = true;
    ask().then((v) => { if (on) setGot({ key, v }); }).catch(() => { if (on) setGot({ key, v: null }); });
    return () => { on = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  return got && got.key === key ? got.v : undefined;
}
export const usePlaceNow = (p: Place | null): AroundWeather | null | undefined => useFor(p ? p.code : null, () => weatherAround({ lat: p!.lat, lng: p!.lng }));
export const usePlaceYear = (p: Place | null): YearWeather | null | undefined => useFor(p ? p.code : null, () => yearAt(p!.lat, p!.lng));
/** the place itself at the top of its page: our own photo of the town, else its best known sight, and only when there is neither the country (Santiago had
 *  mountains 2,000 km away over it). Nothing while it is still being looked up, so no wrong place flashes by */
export function usePlacePhoto(p: Place | null, on = true): { photo: unknown; /** the sight it is, so the page does not show it twice */ sight?: string } {
  const own = p ? cityPhoto(p.code) ?? arrivalPhoto(p.lat, p.lng)?.photo.source ?? null : null, sights = usePlaceSights(own || !on ? null : p);
  if (!p || own) return { photo: own };
  const s = sights?.find((x) => x.photo);
  return s ? { photo: { uri: s.photo.replace(/\/\d+px-/, '/1280px-') }, sight: s.id } : { photo: sights === undefined && on ? null : p.iso ? countryPhoto(p.iso) : null };
}
/** the best known sights within 30 km: an airport is rarely in the town itself */
export const usePlaceSights = (p: Place | null): AroundPlace[] | null | undefined => useFor(p ? p.code : null, () => knownSights({ lat: p!.lat, lng: p!.lng }, 8, true));
/** a square round a place for our own map, "south,west,north,east" */
export const nearTo = (p: Place, h: { lat?: number | null; lng?: number | null }, km = 60) => typeof h.lat === 'number' && typeof h.lng === 'number' && kmBetween(p, { lat: h.lat, lng: h.lng }) <= km;
