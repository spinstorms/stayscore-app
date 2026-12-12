import AsyncStorage from '@react-native-async-storage/async-storage';
import { distanceKm, type LatLng } from './nearby';

/**
 * More for "Around you" than Wikipedia (Oliver 11 Dec: "actually get some information from somewhere else ... stuff
 * around"). Both sources are free, need no key and are asked from the phone; answers are kept per ~1 km square.
 * - OpenStreetMap (Overpass): restaurants, cafés and bars with cuisine and opening hours; museums, galleries,
 *   viewpoints, parks, hot springs, beaches, castles and monuments, with a photo when the map has one.
 * - Open-Meteo: the weather where you are now and today's sunset.
 */

export type OsmKind = 'food' | 'cafe' | 'drink' | 'sight' | 'nature';
export interface OsmPlace {
  id: string;
  name: string;
  kind: OsmKind;
  /** "Icelandic · seafood", "Museum", "Viewpoint" */
  detail: string | null;
  /** true / false when the opening hours are simple enough to read; null when unknown */
  openNow: boolean | null;
  /** the raw OSM opening_hours, so "open now" is read fresh every time */
  hours?: string;
  photo: string | null;
  lat: number;
  lng: number;
  km: number;
}

const OSM_KEY = 'stayodds_around_osm_v1';
const WX_KEY = 'stayodds_around_wx_v1';
const OSM_TTL = 12 * 3600 * 1000;
const WX_TTL = 45 * 60 * 1000;
const OVERPASS = ['https://overpass-api.de/api/interpreter', 'https://overpass.private.coffee/api/interpreter', 'https://overpass.kumi.systems/api/interpreter'];
const UA = { 'User-Agent': 'StayOdds/1.3 (travel app)', Accept: 'application/json' };

async function cached<T>(key: string, cell: string, ttl: number): Promise<T | undefined> {
  try {
    const c = JSON.parse((await AsyncStorage.getItem(key)) || '{}') as Record<string, { at: number; v: T }>;
    const hit = c[cell];
    return hit && Date.now() - hit.at < ttl ? hit.v : undefined;
  } catch {
    return undefined;
  }
}
async function remember<T>(key: string, cell: string, ttl: number, v: T) {
  try {
    const c = JSON.parse((await AsyncStorage.getItem(key)) || '{}') as Record<string, { at: number; v: T }>;
    for (const k of Object.keys(c)) if (Date.now() - c[k].at > ttl) delete c[k];
    c[cell] = { at: Date.now(), v };
    await AsyncStorage.setItem(key, JSON.stringify(c));
  } catch {
    // fine
  }
}

const cap = (s: string) => s.replace(/_/g, ' ').replace(/^./, (c) => c.toUpperCase());

function photoOf(tags: Record<string, string>): string | null {
  const commons = tags.wikimedia_commons;
  if (commons && /^File:/i.test(commons)) {
    return `https://commons.wikimedia.org/wiki/Special:FilePath/${encodeURIComponent(commons.replace(/^File:/i, ''))}?width=640`;
  }
  const img = tags.image;
  if (img && /^https:\/\/.+\.(jpe?g|png|webp)(\?.*)?$/i.test(img)) return img;
  return null;
}

const DAYS = ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'];
/** Reads simple OSM opening_hours ("Mo-Fr 08:00-18:00; Sa 10:00-16:00", "24/7"); null when it can't be sure. */
export function openNowFrom(oh: string | undefined, now = new Date()): boolean | null {
  if (!oh) return null;
  const v = oh.trim();
  if (v === '24/7') return true;
  if (/PH|SH|week|\[|sunrise|sunset|"|\+|off|closed/i.test(v)) return null;
  const today = now.getDay();
  const mins = now.getHours() * 60 + now.getMinutes();
  let decided: boolean | null = false;
  let matchedToday = false;
  for (const rule of v.split(';').map((r) => r.trim()).filter(Boolean)) {
    const m = rule.match(/^((?:[A-Z][a-z](?:-[A-Z][a-z])?,?)+)\s+(.+)$/);
    const daysPart = m ? m[1] : 'Mo-Su';
    const timesPart = m ? m[2] : rule;
    const days = new Set<number>();
    for (const d of daysPart.split(',')) {
      const [a, b] = d.split('-');
      const ia = DAYS.indexOf(a), ib = b ? DAYS.indexOf(b) : ia;
      if (ia < 0 || ib < 0) return null;
      for (let i = ia; ; i = (i + 1) % 7) {
        days.add(i);
        if (i === ib) break;
      }
    }
    if (!days.has(today)) continue;
    matchedToday = true;
    decided = false;
    for (const span of timesPart.split(',')) {
      const t = span.trim().match(/^(\d{1,2}):(\d{2})-(\d{1,2}):(\d{2})$/);
      if (!t) return null;
      const s = +t[1] * 60 + +t[2];
      let e = +t[3] * 60 + +t[4];
      if (e <= s) e += 24 * 60;
      if ((mins >= s && mins < e) || (mins + 24 * 60 >= s && mins + 24 * 60 < e)) decided = true;
    }
  }
  return matchedToday ? decided : false;
}

function kindOf(t: Record<string, string>): { kind: OsmKind; detail: string | null } | null {
  const cuisine = t.cuisine ? t.cuisine.split(';').slice(0, 2).map(cap).join(' · ') : null;
  if (t.amenity === 'restaurant') return { kind: 'food', detail: cuisine || 'Restaurant' };
  if (t.amenity === 'cafe') return { kind: 'cafe', detail: cuisine || 'Café' };
  if (t.amenity === 'bar' || t.amenity === 'pub') return { kind: 'drink', detail: t.amenity === 'pub' ? 'Pub' : 'Bar' };
  if (t.tourism === 'museum') return { kind: 'sight', detail: 'Museum' };
  if (t.tourism === 'gallery') return { kind: 'sight', detail: 'Gallery' };
  if (t.tourism === 'viewpoint') return { kind: 'nature', detail: 'Viewpoint' };
  if (t.tourism === 'attraction') return { kind: 'sight', detail: 'Sight' };
  if (t.historic) return { kind: 'sight', detail: cap(t.historic === 'yes' ? 'historic site' : t.historic) };
  if (t.natural === 'hot_spring') return { kind: 'nature', detail: 'Hot spring' };
  if (t.natural === 'beach') return { kind: 'nature', detail: 'Beach' };
  if (t.natural === 'waterfall' || t.waterway === 'waterfall') return { kind: 'nature', detail: 'Waterfall' };
  if (t.leisure === 'park') return { kind: 'nature', detail: 'Park' };
  return null;
}

/** Food, drink and sights near you from OpenStreetMap (food within ~1.5 km, sights within ~6 km). */
export async function osmAround(here: LatLng): Promise<OsmPlace[]> {
  const cell = `${here.lat.toFixed(2)},${here.lng.toFixed(2)}`;
  const hit = await cached<OsmPlace[]>(OSM_KEY, cell, OSM_TTL);
  const freshen = (list: OsmPlace[]) => list.map((p) => ({ ...p, openNow: openNowFrom(p.hours) }));
  if (hit) return freshen(hit);
  const { lat, lng } = here;
  const q = `[out:json][timeout:12];(
    nwr(around:1500,${lat},${lng})[amenity~"^(restaurant|cafe|bar|pub)$"][name];
    nwr(around:6000,${lat},${lng})[tourism~"^(museum|gallery|viewpoint|attraction)$"][name];
    nwr(around:6000,${lat},${lng})[historic~"^(castle|monument|memorial|ruins|church|archaeological_site|yes)$"][name];
    nwr(around:8000,${lat},${lng})[natural~"^(hot_spring|beach)$"][name];
    nwr(around:8000,${lat},${lng})[waterway=waterfall][name];
    nwr(around:3000,${lat},${lng})[leisure=park][name];
  );out center tags 250;`;
  try {
    // the public map servers come and go (11 Dec: the main one was down): try each for 12 s, use the first answer
    let j: any = null;
    for (const host of OVERPASS) {
      const ac = new AbortController();
      const timer = setTimeout(() => ac.abort(), 12000);
      try {
        const r = await fetch(host, {
          signal: ac.signal,
          method: 'POST',
          headers: { ...UA, 'Content-Type': 'application/x-www-form-urlencoded' },
          body: `data=${encodeURIComponent(q)}`,
        });
        const text = r.ok ? await r.text() : '';
        if (text.startsWith('{')) j = JSON.parse(text);
      } catch {
        // next server
      } finally {
        clearTimeout(timer);
      }
      if (j?.elements) break;
    }
    if (!j?.elements) return [];
    const seen = new Set<string>();
    const list: OsmPlace[] = [];
    for (const e of (j?.elements ?? []) as any[]) {
      const t = (e.tags ?? {}) as Record<string, string>;
      const name = t['name:en'] || t.name;
      const la = e.lat ?? e.center?.lat, lo = e.lon ?? e.center?.lon;
      if (!name || la == null || lo == null) continue;
      const k = kindOf(t);
      if (!k) continue;
      const dedupe = name.toLowerCase();
      if (seen.has(dedupe)) continue;
      seen.add(dedupe);
      list.push({
        id: `osm:${e.type}/${e.id}`,
        name,
        kind: k.kind,
        detail: k.detail,
        openNow: openNowFrom(t.opening_hours),
        hours: t.opening_hours,
        photo: photoOf(t),
        lat: la,
        lng: lo,
        km: distanceKm(here, { lat: la, lng: lo }),
      });
    }
    list.sort((a, b) => a.km - b.km);
    await remember(OSM_KEY, cell, OSM_TTL, list);
    return list;
  } catch {
    return [];
  }
}

export interface AroundWeather {
  tempC: number;
  label: string;
  icon: 'sunny' | 'partly-sunny' | 'cloudy' | 'rainy' | 'snow' | 'thunderstorm' | 'cloud';
  sunset: string | null;
}

function wx(code: number): Pick<AroundWeather, 'label' | 'icon'> {
  if (code === 0) return { label: 'Clear', icon: 'sunny' };
  if (code <= 2) return { label: 'Partly cloudy', icon: 'partly-sunny' };
  if (code === 3) return { label: 'Cloudy', icon: 'cloudy' };
  if (code <= 48) return { label: 'Fog', icon: 'cloud' };
  if (code <= 67 || (code >= 80 && code <= 82)) return { label: code >= 61 || code >= 80 ? 'Rain' : 'Drizzle', icon: 'rainy' };
  if (code <= 77 || code === 85 || code === 86) return { label: 'Snow', icon: 'snow' };
  return { label: 'Storms', icon: 'thunderstorm' };
}

/** The weather where you are and today's sunset (Open-Meteo, free, no key). */
export async function weatherAround(here: LatLng): Promise<AroundWeather | null> {
  const cell = `${here.lat.toFixed(1)},${here.lng.toFixed(1)}`;
  const hit = await cached<AroundWeather>(WX_KEY, cell, WX_TTL);
  if (hit) return hit;
  try {
    const r = await fetch(
      `https://api.open-meteo.com/v1/forecast?latitude=${here.lat}&longitude=${here.lng}&current=temperature_2m,weather_code&daily=sunset&timezone=auto&forecast_days=1`,
      { headers: UA }
    );
    if (!r.ok) return null;
    const j = await r.json();
    const t = j?.current?.temperature_2m;
    const c = j?.current?.weather_code;
    if (typeof t !== 'number' || typeof c !== 'number') return null;
    const ss = j?.daily?.sunset?.[0];
    const v: AroundWeather = { tempC: Math.round(t), ...wx(c), sunset: typeof ss === 'string' ? ss.slice(11, 16) : null };
    await remember(WX_KEY, cell, WX_TTL, v);
    return v;
  } catch {
    return null;
  }
}
