import { Platform } from 'react-native';
import { t } from './i18n';
import { haversineKm, thinLine, type LatLng } from './roadTrip';

/**
 * Directions shown inside StayOdds (build 1.3.6+). iPhone: Apple Maps routes through the StayOddsDirections native
 * module (MapKit MKDirections, free, no key): drive and walk give the line, distance, time and Apple's own steps in
 * the phone's language; transit gives the time only. Android, web and older iPhone builds (which get this file by
 * an over-the-air update but have no native module) use the same free public OSRM server as the road trip planner
 * (lib/roadTrip.ts) for driving, and the FOSSGIS OSRM foot server for walking. No Google Directions API (paid).
 */

export type TravelMode = 'drive' | 'walk' | 'transit';

export type RouteStep = {
  /** what to do, e.g. "Turn left" (OSRM) or Apple's full sentence "Turn left onto Hringbraut" */
  text: string;
  /** the road to take, when it isn't already in the text */
  road?: string | null;
  meters: number;
  icon: StepIcon;
  /** Apple's warning for this step, e.g. tolls */
  note?: string | null;
};

export type StepIcon = 'depart' | 'left' | 'right' | 'straight' | 'uturn' | 'roundabout' | 'merge' | 'arrive';

export type DirectionsRoute = {
  mode: TravelMode;
  seconds: number;
  meters: number | null;
  line: LatLng[];
  steps: RouteStep[];
  source: 'apple' | 'osrm';
  /**
   * Walk only: no footpath route joins up from exactly where the phone is (an airport airside, a motorway services),
   * so the way is the nearest path that does, or, failing that, the roads at walking pace. Shown as "about".
   */
  estimate?: boolean;
  /** transit only: when to leave and arrive (ms since 1970) */
  departAt?: number;
  arriveAt?: number;
};

type NativeDirections = {
  version?: () => number;
  route?: (fromLat: number, fromLng: number, toLat: number, toLng: number, mode: TravelMode) => Promise<unknown>;
  cancel?: () => void;
};

let cached: NativeDirections | null | undefined;
function native(): NativeDirections | null {
  if (cached !== undefined) return cached;
  cached = null;
  if (Platform.OS !== 'ios') return cached;
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { requireOptionalNativeModule } = require('expo-modules-core');
    cached = (requireOptionalNativeModule('StayOddsDirections') as NativeDirections | null) ?? null;
  } catch {
    cached = null;
  }
  return cached;
}

/** True on builds with Apple Maps routes (iPhone 1.3.6+). */
export function hasAppleDirections(): boolean {
  return typeof native()?.route === 'function';
}

/** Public transport times can be shown in the app (Apple Maps only; OSRM has no transit). */
export function canShowTransit(): boolean {
  return hasAppleDirections();
}

export function cancelDirections(): void {
  try {
    native()?.cancel?.();
  } catch {
    // nothing to stop
  }
}

// ---------- Apple Maps ----------

function appleIcon(text: string): StepIcon {
  const s = text.toLowerCase();
  if (/u-turn|make a u/.test(s)) return 'uturn';
  if (/roundabout|rotary/.test(s)) return 'roundabout';
  if (/arrive|destination/.test(s)) return 'arrive';
  if (/\bleft\b/.test(s)) return 'left';
  if (/\bright\b/.test(s)) return 'right';
  if (/merge|exit|ramp/.test(s)) return 'merge';
  return 'straight';
}

async function appleRoute(from: LatLng, to: LatLng, mode: TravelMode): Promise<DirectionsRoute | null> {
  const m = native();
  if (!m?.route) return null;
  const raw = (await m.route(from.lat, from.lng, to.lat, to.lng, mode)) as {
    seconds?: number;
    meters?: number;
    line?: number[];
    steps?: { text?: string; meters?: number; notice?: string }[];
    departAt?: number;
    arriveAt?: number;
  } | null;
  if (!raw || !(typeof raw.seconds === 'number' && raw.seconds > 0)) return null;
  const line: LatLng[] = [];
  const flat = Array.isArray(raw.line) ? raw.line : [];
  for (let i = 0; i + 1 < flat.length; i += 2) line.push({ lat: flat[i], lng: flat[i + 1] });
  const steps: RouteStep[] = (raw.steps ?? [])
    .filter((s) => typeof s.text === 'string' && s.text.trim())
    .map((s, i, all) => ({
      text: s.text!.trim(),
      road: null,
      note: s.notice || null,
      meters: typeof s.meters === 'number' ? s.meters : 0,
      icon: i === all.length - 1 ? 'arrive' : appleIcon(s.text!),
    }));
  return {
    mode,
    seconds: raw.seconds,
    meters: typeof raw.meters === 'number' && raw.meters > 0 ? raw.meters : null,
    line,
    steps,
    source: 'apple',
    departAt: raw.departAt,
    arriveAt: raw.arriveAt,
  };
}

// ---------- OSRM (Android, web, older iPhone builds) ----------

/** The road trip planner's server (driving) and the FOSSGIS foot server (walking). Both free, no key. */
const OSRM = {
  drive: 'https://router.project-osrm.org/route/v1/driving',
  // FOSSGIS serves each profile under its own path; the last part is the profile name OSRM expects
  walk: 'https://routing.openstreetmap.de/routed-foot/route/v1/foot',
} as const;

type OsrmStep = {
  distance: number;
  name?: string;
  ref?: string;
  maneuver?: { type?: string; modifier?: string; exit?: number };
};
type OsrmResponse = {
  code?: string;
  routes?: { distance: number; duration: number; geometry?: { coordinates?: [number, number][] }; legs?: { steps?: OsrmStep[] }[] }[];
};

function turnText(modifier?: string): { text: string; icon: StepIcon } {
  switch (modifier) {
    case 'left':
      return { text: t('Turn left'), icon: 'left' };
    case 'right':
      return { text: t('Turn right'), icon: 'right' };
    case 'slight left':
      return { text: t('Bear left'), icon: 'left' };
    case 'slight right':
      return { text: t('Bear right'), icon: 'right' };
    case 'sharp left':
      return { text: t('Sharp left'), icon: 'left' };
    case 'sharp right':
      return { text: t('Sharp right'), icon: 'right' };
    case 'uturn':
      return { text: t('Make a U-turn'), icon: 'uturn' };
    default:
      return { text: t('Continue straight'), icon: 'straight' };
  }
}

function keepText(modifier?: string): { text: string; icon: StepIcon } {
  if (modifier && /left/.test(modifier)) return { text: t('Keep left'), icon: 'left' };
  if (modifier && /right/.test(modifier)) return { text: t('Keep right'), icon: 'right' };
  return { text: t('Continue straight'), icon: 'straight' };
}

/** OSRM gives the manoeuvre, not words: these are written here (short, with the road on its own line). */
function osrmStep(s: OsrmStep, destName: string): RouteStep | null {
  const type = s.maneuver?.type || '';
  const mod = s.maneuver?.modifier;
  const road = [s.name, s.ref && s.ref !== s.name ? s.ref : null].filter(Boolean).join(' · ') || null;
  let out: { text: string; icon: StepIcon };
  switch (type) {
    case 'depart':
      out = { text: t('Head off'), icon: 'depart' };
      break;
    case 'arrive':
      return { text: t('Arrive'), road: destName, meters: 0, icon: 'arrive' };
    case 'merge':
      out = { text: t('Merge'), icon: 'merge' };
      break;
    case 'on ramp':
      out = { text: t('Take the slip road'), icon: 'merge' };
      break;
    case 'off ramp':
      out = { text: t('Take the exit'), icon: 'merge' };
      break;
    case 'fork':
      out = keepText(mod);
      break;
    case 'roundabout':
    case 'rotary':
    case 'roundabout turn':
    case 'exit roundabout':
    case 'exit rotary':
      out = s.maneuver?.exit
        ? { text: t('At the roundabout, take exit {n}', { n: s.maneuver.exit }), icon: 'roundabout' }
        : { text: t('Go round the roundabout'), icon: 'roundabout' };
      break;
    case 'notification':
      return null;
    case 'new name':
    case 'continue':
      if (!mod || mod === 'straight') {
        out = { text: t('Continue straight'), icon: 'straight' };
        break;
      }
      out = turnText(mod);
      break;
    default:
      // turn, end of road and anything new OSRM adds
      out = turnText(mod);
  }
  return { ...out, road, meters: s.distance || 0 };
}

async function osrmRoute(from: LatLng, to: LatLng, mode: 'drive' | 'walk', destName: string, timeoutMs = 12000): Promise<DirectionsRoute | null> {
  const path = `${from.lng.toFixed(5)},${from.lat.toFixed(5)};${to.lng.toFixed(5)},${to.lat.toFixed(5)}`;
  const url = `${OSRM[mode]}/${path}?overview=full&geometries=geojson&steps=true`;
  const ctrl = typeof AbortController !== 'undefined' ? new AbortController() : null;
  const timer = setTimeout(() => ctrl?.abort(), timeoutMs);
  try {
    const res = await fetch(url, ctrl ? { signal: ctrl.signal } : undefined);
    if (!res.ok) return null;
    const json = (await res.json()) as OsrmResponse;
    const r = json.routes?.[0];
    const raw = r?.geometry?.coordinates;
    if (json.code !== 'Ok' || !r || !raw || raw.length < 2) return null;
    const line = thinLine(
      raw.map(([lng, lat]) => ({ lat, lng })),
      700,
    );
    const steps = (r.legs ?? [])
      .flatMap((l) => l.steps ?? [])
      .map((s) => osrmStep(s, destName))
      .filter((s): s is RouteStep => Boolean(s));
    // the public car server answers every profile with car times; walking from the foot server is real, but guard
    // against a car-speed answer anyway (walking at 5 km/h)
    let seconds = r.duration;
    if (mode === 'walk') seconds = Math.max(seconds, (r.distance / 1000 / 5) * 3600);
    return { mode, seconds, meters: r.distance, line, steps, source: 'osrm' };
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

/**
 * The route from `from` to `to`. Apple Maps when this build has it, else OSRM (no transit there: null).
 * Null when no route is found or the phone is offline.
 */
export async function fetchDirections(from: LatLng, to: LatLng, mode: TravelMode, destName = ''): Promise<DirectionsRoute | null> {
  if (hasAppleDirections()) {
    try {
      const r = await appleRoute(from, to, mode);
      if (r) return r;
    } catch {
      // fall through to OSRM
    }
    if (mode === 'transit') return null;
  }
  if (mode === 'transit') return null;
  // walking routes over 60 km aren't useful (and the foot server is slow on them)
  if (mode === 'walk' && haversineKm(from, to) > 60) return null;
  const direct = await osrmRoute(from, to, mode, destName);
  if (direct || mode !== 'walk') return direct;
  return walkFallback(from, to, destName);
}

/** A point `km` along the straight line from a to b. */
function towards(a: LatLng, b: LatLng, km: number): LatLng {
  const d = Math.max(0.001, haversineKm(a, b));
  const f = Math.min(0.9, km / d);
  return { lat: a.lat + (b.lat - a.lat) * f, lng: a.lng + (b.lng - a.lng) * f };
}

/**
 * The foot server says "NoRoute" when the start snaps onto a path cut off from the rest (Heathrow airside, Oliver's
 * Duo, 11 Dec 2026: "No walking route found" for an 11-mile trip). Try from a little way towards the hotel, where
 * the paths join the town, and draw the first bit straight. If even that fails, use the drive route at walking pace.
 */
async function walkFallback(from: LatLng, to: LatLng, destName: string): Promise<DirectionsRoute | null> {
  for (const km of [0.4, 1, 2]) {
    if (haversineKm(from, to) < km * 2) break;
    const start = towards(from, to, km);
    const r = await osrmRoute(start, to, 'walk', destName, 9000);
    if (r) {
      const gap = haversineKm(from, start) * 1000 * 1.3;
      return {
        ...r,
        seconds: r.seconds + (gap / 1000 / 5) * 3600,
        meters: (r.meters ?? 0) + gap,
        line: [from, ...r.line],
        estimate: true,
      };
    }
  }
  const car = await osrmRoute(from, to, 'drive', destName, 9000);
  if (!car || !car.meters) return null;
  return { ...car, mode: 'walk', seconds: (car.meters / 1000 / 4.8) * 3600, steps: [], estimate: true };
}

// ---------- formatting ----------

/** "12 min", "1 h 20 min" */
export function fmtDuration(seconds: number): string {
  const total = Math.max(1, Math.round(seconds / 60));
  const h = Math.floor(total / 60);
  const m = total % 60;
  if (!h) return t('{m} min', { m });
  return m ? t('{h} h {m} min', { h, m }) : t('{h} h', { h });
}

/** Miles and yards for British and American English, metres and kilometres for everyone else. */
export function fmtDistance(meters: number): string {
  const miles = /^en-(GB|US)/.test(Intl.DateTimeFormat().resolvedOptions().locale || '');
  if (miles) {
    const mi = meters / 1609.344;
    if (mi < 0.1) return `${Math.max(10, Math.round((meters * 1.09361) / 10) * 10)} yd`;
    return `${mi < 10 ? mi.toFixed(1) : Math.round(mi).toLocaleString('en-GB')} mi`;
  }
  if (meters < 1000) return `${Math.max(10, Math.round(meters / 10) * 10)} m`;
  const km = meters / 1000;
  return `${km < 10 ? km.toFixed(1) : Math.round(km).toLocaleString()} km`;
}

/** "14:35" in the phone's own clock style */
export function fmtClock(ms: number): string {
  try {
    return new Date(ms).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  } catch {
    const d = new Date(ms);
    return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
  }
}
