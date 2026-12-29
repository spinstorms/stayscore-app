import { airportTimeZone, nearestAirport } from './airports';
import { localHotelName, localLangFor, tomorrowWeather } from './travelExtras';
import { translateMany } from './translate';
import type { WidgetTripSnapshot, WidgetTripStop } from './widgetSync';

/**
 * Extra data for the Apple Watch taxi card and bedside clock (build 1.3.5+ Watch app). It rides inside the normal
 * widget snapshot as `watchExtras`, so it reaches the Watch through the existing syncSnapshot → App Group +
 * WatchConnectivity path with no native change on the phone. Older Watch apps and the iPhone widgets ignore the key.
 *
 * Everything here comes from helpers that already exist and cache their answers on the phone:
 * - localHotelName: the hotel's name and street in the local script (OpenStreetMap, once per hotel)
 * - translateMany: "Please take me to" (and the hotel's name when the map has none) on the phone, never prompting
 *   for a download here
 * - nearestAirport + airportTimeZone: the hotel's time zone, from the bundled airport list
 * - tomorrowWeather: sunrise and tomorrow's forecast (Open-Meteo, cached 3 h), for the stay you're in tonight
 *
 * It never holds up the widget sync for long: the whole lookup has a time limit, and whatever didn't arrive in time
 * is cached by then and goes with the next sync.
 */

const BUDGET_MS = 4000;

export interface WatchStayExtra {
  /** the stop id in the snapshot's upcomingTrip.stops */
  hotelId: string;
  /** English name, as the snapshot shows it */
  name: string;
  /** language code of the local script (th, ja, zh, ...), null when English is fine */
  lang: string | null;
  /** the hotel's name in the local script (from the map, or translated on the phone when `translated`) */
  localName: string | null;
  /** street, district and city in the local script */
  localAddress: string | null;
  /** "Please take me to" in the local language (phone translation); the Watch has its own list as a fallback */
  head: string | null;
  /** the local name was translated on the phone rather than found on the map */
  translated: boolean;
  /** IANA time zone of the hotel, e.g. Asia/Bangkok */
  timeZone: string | null;
}

export interface WatchDay {
  /** the day this forecast is for, YYYY-MM-DD in the hotel's time zone */
  date: string;
  /** local sunrise "07:41" */
  sunrise: string | null;
  maxC: number | null;
  minC: number | null;
  rainPct: number | null;
  /** WMO weather code */
  code: number | null;
}

export interface WatchExtras {
  v: 1;
  /** the stay the phone thinks you're in tonight (the Watch works it out again from the dates) */
  currentId: string | null;
  stays: WatchStayExtra[];
  /** tomorrow at the current stay */
  weather: { hotelId: string; timeZone: string | null; days: WatchDay[] } | null;
}

function withTimeout<T>(p: Promise<T>, ms: number): Promise<T | null> {
  return new Promise((resolve) => {
    const t = setTimeout(() => resolve(null), ms);
    p.then(
      (v) => {
        clearTimeout(t);
        resolve(v);
      },
      () => {
        clearTimeout(t);
        resolve(null);
      }
    );
  });
}

function isoToday(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function addDays(iso: string, n: number): string {
  const [y, m, d] = iso.split('-').map(Number);
  const x = new Date(y, m - 1, d + n);
  return `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}-${String(x.getDate()).padStart(2, '0')}`;
}

/** Tonight's stay: the one whose dates cover today, else the next one, else the first. Same rule as the Watch. */
export function currentStop(trip: WidgetTripSnapshot | null | undefined): WidgetTripStop | null {
  const stops = trip?.stops ?? [];
  if (!stops.length) return null;
  const today = isoToday();
  const now = stops.find((s) => s.checkInISO && s.checkInISO <= today && today < addDays(s.checkInISO, Math.max(1, s.nights)));
  if (now) return now;
  return stops.find((s) => s.checkInISO && s.checkInISO > today) ?? stops[0];
}

function hotelZone(st: WidgetTripStop): string | null {
  if (typeof st.lat !== 'number' || typeof st.lng !== 'number') return null;
  return airportTimeZone(nearestAirport(st.lat, st.lng, 400)?.code) ?? null;
}

/** YYYY-MM-DD for `at` in a time zone (en-CA formats dates that way) */
function dateInZone(at: Date, zone: string | null): string | null {
  try {
    return new Intl.DateTimeFormat('en-CA', { timeZone: zone ?? undefined, year: 'numeric', month: '2-digit', day: '2-digit' }).format(at);
  } catch {
    return null;
  }
}

async function stayExtra(st: WidgetTripStop): Promise<WatchStayExtra> {
  const lang = localLangFor(st.country);
  const out: WatchStayExtra = { hotelId: st.id, name: st.name, lang, localName: null, localAddress: null, head: null, translated: false, timeZone: hotelZone(st) };
  if (!lang) return out;
  if (typeof st.lat === 'number' && typeof st.lng === 'number') {
    const local = await localHotelName({ id: st.id, name: st.name, location: st.location, country: st.country, lat: st.lat, lng: st.lng }).catch(() => null);
    if (local) {
      out.localName = local.name && local.name !== st.name ? local.name : null;
      out.localAddress = local.address;
    }
  }
  // the heading, and the name when the map has none: on-device translation, cached, never asking to download here
  const needName = !out.localName;
  const texts = needName ? ['Please take me to', st.name] : ['Please take me to'];
  const tx = await translateMany(texts, lang, 'en', false).catch(() => null);
  if (tx) {
    if (tx[0] && tx[0] !== texts[0]) out.head = tx[0];
    if (needName && tx[1] && tx[1] !== st.name) {
      out.localName = tx[1];
      out.translated = true;
    }
  }
  return out;
}

async function build(trip: WidgetTripSnapshot): Promise<WatchExtras> {
  const cur = currentStop(trip);
  // the stay you're in and the next one (the taxi you'll want tomorrow); the rest get the time zone only, so the
  // first sync of a long trip doesn't send a burst of map lookups (OpenStreetMap asks for one a second)
  const curIdx = cur ? trip.stops.findIndex((s) => s.id === cur.id) : 0;
  const near = new Set(trip.stops.slice(Math.max(0, curIdx), curIdx + 2).map((s) => s.id));
  const stays: WatchStayExtra[] = [];
  for (const st of trip.stops.slice(0, 6)) {
    if (near.has(st.id)) stays.push(await stayExtra(st));
    else stays.push({ hotelId: st.id, name: st.name, lang: localLangFor(st.country), localName: null, localAddress: null, head: null, translated: false, timeZone: hotelZone(st) });
  }
  let weather: WatchExtras['weather'] = null;
  if (cur && typeof cur.lat === 'number' && typeof cur.lng === 'number') {
    const tm = await tomorrowWeather(cur.lat, cur.lng).catch(() => null);
    const zone = stays.find((s) => s.hotelId === cur.id)?.timeZone ?? null;
    // Open-Meteo's "tomorrow" is the hotel's tomorrow (timezone=auto)
    const date = dateInZone(new Date(Date.now() + 24 * 3600_000), zone);
    if (tm && date) {
      weather = { hotelId: cur.id, timeZone: zone, days: [{ date, sunrise: tm.sunrise, maxC: tm.maxC, minC: tm.minC, rainPct: tm.rainPct, code: tm.code }] };
    }
  }
  return { v: 1, currentId: cur?.id ?? null, stays, weather };
}

/**
 * The Watch extras for the trip coming up next (the snapshot's upcomingTrip), or null when there's no trip. The example
 * trip gets them too: the Watch shows its taxi card, which stood there in English with no address (29 Dec 2026). Resolves within about 4 seconds whatever the network does.
 */
export async function buildWatchExtras(trip: WidgetTripSnapshot | null | undefined): Promise<WatchExtras | null> {
  if (!trip || !trip.stops?.length) return null;
  return withTimeout(build(trip), BUDGET_MS);
}
