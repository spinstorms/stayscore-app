import AsyncStorage from '@react-native-async-storage/async-storage';
import { nearestAirport, zoneOffsetMinutes } from './airports';
import { BRAND } from './brand';
import { t } from './i18n';
import { isLatinScript, localLangFor, usesTraditionalChinese } from './localLanguage';

/**
 * Small, free travel helpers for the fold boards (Oliver 11 Dec: "build them all in"):
 * - jetLagPlan: a two-line plan from the time zones alone (no data, no cost)
 * - arrivalInfo: plugs, money, tipping, emergency number, SIM, kept in the app so it works before you're online
 * - overPlace: what the plane is flying over, from the bundled airport list
 * - localHotelName: the hotel's name and address in the local language for a taxi driver (the website's per-hotel
 *   table first, then OpenStreetMap Nominatim, free, once per hotel, cached for good)
 * - tomorrowWeather: sunrise and tomorrow's forecast for the bedside clock (Open-Meteo, free, cached 3 h)
 */

const UA = { 'User-Agent': 'StayOdds/1.3 (travel app)', Accept: 'application/json' };

// ---------- jet lag ----------

export interface JetLagPlan {
  shiftHours: number;
  direction: 'east' | 'west';
  onBoard: string;
  firstDay: string;
}

/** A simple plan for a shift of 3+ hours. arriveLocalHour is the arrival time at the destination (0-24). */
export function jetLagPlan(homeZone: string, destZone: string, at: Date, arriveLocalHour: number | null): JetLagPlan | null {
  let diff = 0;
  try {
    diff = (zoneOffsetMinutes(destZone, at) - zoneOffsetMinutes(homeZone, at)) / 60;
  } catch {
    return null;
  }
  if (diff > 12) diff -= 24;
  if (diff < -12) diff += 24;
  const shift = Math.round(Math.abs(diff));
  if (shift < 3) return null;
  const direction = diff > 0 ? 'east' : 'west';
  const h = arriveLocalHour ?? 12;
  let onBoard: string;
  if (h >= 5 && h < 13) onBoard = t('Sleep on the plane and wake up for landing');
  else if (h >= 13 && h < 19) onBoard = t('Nap early on, then stay awake for the last few hours');
  else onBoard = t('Stay awake on the plane, then sleep when you get to the hotel');
  const firstDay = jetLagFirstDayTip(direction, null);
  return { shiftHours: shift, direction, onBoard, firstDay };
}

/**
 * The first-day tip, for the time it is now where you've landed when that's known, so it never says "no coffee after
 * 14:00" at 15:08 (final test 12 Dec).
 */
export function jetLagFirstDayTip(direction: 'east' | 'west', localHour: number | null): string {
  const h = localHour != null && Number.isFinite(localHour) ? localHour : null;
  if (direction === 'east') {
    if (h == null || h < 11) return t('Get outside in the morning light, no coffee after 14:00, bed by 22:00 local time');
    if (h < 14) return t('Get some daylight, last coffee before 14:00, bed by 22:00 local time');
    if (h < 21) return t('No more coffee today, get some daylight, then bed by 22:00 local time');
    return t('Wind down now and sleep by 22:00 local time');
  }
  if (h != null && h >= 21) return t('Stay up a little longer, then sleep when you are tired');
  if (h != null && h >= 16) return t('Get outside in the evening light and stay up until at least 21:00 local time');
  return t('Get outside in the late afternoon light and stay up until at least 21:00 local time');
}

// ---------- arrival card ----------

export interface ArrivalInfo {
  country: string;
  plugs: string;
  currency: string;
  tipping: string;
  emergency: string;
  sim: string;
}

const ARRIVAL: (ArrivalInfo & { zones: string[]; names?: string[] })[] = [
  { country: 'Thailand', zones: ['Asia/Bangkok'], plugs: 'Type A, B, C', currency: 'Thai baht (฿)', tipping: 'Round up, 10% if no service charge', emergency: '191, tourist police 1155', sim: 'AIS, True or dtac desks in arrivals' },
  { country: 'United Kingdom', zones: ['Europe/London'], names: ['UK', 'England', 'Scotland', 'Wales'], plugs: 'Type G', currency: 'Pound (£)', tipping: '10 to 12.5% if not added', emergency: '999 or 112', sim: 'EE, Vodafone, Three, O2 shops' },
  { country: 'France', zones: ['Europe/Paris'], plugs: 'Type C, E', currency: 'Euro (€)', tipping: 'Service included, round up', emergency: '112', sim: 'Orange, SFR, Free, Bouygues' },
  { country: 'Italy', zones: ['Europe/Rome'], plugs: 'Type C, F, L', currency: 'Euro (€)', tipping: 'Coperto added, round up', emergency: '112', sim: 'TIM, Vodafone, WindTre, Iliad' },
  { country: 'Spain', zones: ['Europe/Madrid', 'Atlantic/Canary'], plugs: 'Type C, F', currency: 'Euro (€)', tipping: 'Round up, 5 to 10% for great service', emergency: '112', sim: 'Movistar, Orange, Vodafone' },
  { country: 'Portugal', zones: ['Europe/Lisbon', 'Atlantic/Madeira', 'Atlantic/Azores'], plugs: 'Type C, F', currency: 'Euro (€)', tipping: 'Round up, 5 to 10%', emergency: '112', sim: 'MEO, Vodafone, NOS' },
  { country: 'Greece', zones: ['Europe/Athens'], plugs: 'Type C, F', currency: 'Euro (€)', tipping: '5 to 10%', emergency: '112', sim: 'Cosmote, Vodafone, Nova' },
  { country: 'Germany', zones: ['Europe/Berlin'], plugs: 'Type C, F', currency: 'Euro (€)', tipping: 'Round up, 5 to 10%', emergency: '112', sim: 'Telekom, Vodafone, O2' },
  { country: 'Switzerland', zones: ['Europe/Zurich'], plugs: 'Type C, J', currency: 'Swiss franc (CHF)', tipping: 'Service included, round up', emergency: '112', sim: 'Swisscom, Sunrise, Salt' },
  { country: 'Austria', zones: ['Europe/Vienna'], plugs: 'Type C, F', currency: 'Euro (€)', tipping: 'Round up, 5 to 10%', emergency: '112', sim: 'A1, Magenta, Drei' },
  { country: 'Netherlands', zones: ['Europe/Amsterdam'], plugs: 'Type C, F', currency: 'Euro (€)', tipping: 'Round up', emergency: '112', sim: 'KPN, Vodafone, Odido' },
  { country: 'Ireland', zones: ['Europe/Dublin'], plugs: 'Type G', currency: 'Euro (€)', tipping: '10 to 15%', emergency: '112 or 999', sim: 'Vodafone, Three, Eir' },
  { country: 'Iceland', zones: ['Atlantic/Reykjavik'], plugs: 'Type C, F', currency: 'Icelandic króna (kr)', tipping: 'Not expected', emergency: '112', sim: 'Síminn, Vodafone, Nova' },
  { country: 'Norway', zones: ['Europe/Oslo'], plugs: 'Type C, F', currency: 'Norwegian krone (kr)', tipping: 'Round up', emergency: '112', sim: 'Telenor, Telia' },
  { country: 'Croatia', zones: ['Europe/Zagreb'], plugs: 'Type C, F', currency: 'Euro (€)', tipping: '10%', emergency: '112', sim: 'Hrvatski Telekom, A1' },
  { country: 'Türkiye', zones: ['Europe/Istanbul'], names: ['Turkey'], plugs: 'Type C, F', currency: 'Turkish lira (₺)', tipping: '10%', emergency: '112', sim: 'Turkcell, Vodafone, Türk Telekom' },
  { country: 'United Arab Emirates', zones: ['Asia/Dubai'], names: ['UAE', 'Dubai'], plugs: 'Type G', currency: 'Dirham (AED)', tipping: '10 to 15% if not added', emergency: '999', sim: 'Free tourist SIM at Dubai arrivals, du, Etisalat' },
  { country: 'Qatar', zones: ['Asia/Qatar'], plugs: 'Type G, D', currency: 'Qatari riyal (QAR)', tipping: '10%', emergency: '999', sim: 'Ooredoo, Vodafone' },
  { country: 'Oman', zones: ['Asia/Muscat'], plugs: 'Type G', currency: 'Omani rial (OMR)', tipping: '10%', emergency: '9999', sim: 'Omantel, Ooredoo' },
  { country: 'Maldives', zones: ['Indian/Maldives'], plugs: 'Type G, D', currency: 'Rufiyaa (MVR), US dollars widely used', tipping: 'Service charge added, extra for your butler', emergency: '119', sim: 'Dhiraagu or Ooredoo at Malé arrivals' },
  { country: 'Sri Lanka', zones: ['Asia/Colombo'], plugs: 'Type D, G', currency: 'Sri Lankan rupee (LKR)', tipping: '10%', emergency: '119', sim: 'Dialog, Mobitel' },
  { country: 'India', zones: ['Asia/Kolkata', 'Asia/Calcutta'], plugs: 'Type C, D, M', currency: 'Indian rupee (₹)', tipping: '10%', emergency: '112', sim: 'Airtel, Jio' },
  { country: 'Indonesia', zones: ['Asia/Makassar', 'Asia/Jakarta'], names: ['Bali'], plugs: 'Type C, F', currency: 'Rupiah (Rp)', tipping: 'Round up, service often added', emergency: '112', sim: 'Telkomsel, XL at the airport' },
  { country: 'Malaysia', zones: ['Asia/Kuala_Lumpur', 'Asia/Kuching'], plugs: 'Type G', currency: 'Ringgit (RM)', tipping: 'Not expected', emergency: '999', sim: 'Maxis, Celcom, Digi' },
  { country: 'Singapore', zones: ['Asia/Singapore'], plugs: 'Type G', currency: 'Singapore dollar (S$)', tipping: 'Not expected', emergency: '999, ambulance 995', sim: 'Singtel, StarHub, M1' },
  { country: 'Vietnam', zones: ['Asia/Ho_Chi_Minh', 'Asia/Saigon'], plugs: 'Type A, C', currency: 'Dong (₫)', tipping: 'Round up', emergency: '113 police, 115 ambulance', sim: 'Viettel, Vinaphone' },
  { country: 'Cambodia', zones: ['Asia/Phnom_Penh'], plugs: 'Type A, C, G', currency: 'Riel, US dollars widely used', tipping: 'Round up', emergency: '117', sim: 'Smart, Cellcard' },
  { country: 'Japan', zones: ['Asia/Tokyo'], plugs: 'Type A, B', currency: 'Yen (¥)', tipping: 'Not done', emergency: '110 police, 119 ambulance', sim: 'eSIM or airport SIM counters' },
  { country: 'South Korea', zones: ['Asia/Seoul'], plugs: 'Type C, F', currency: 'Won (₩)', tipping: 'Not done', emergency: '112, 119', sim: 'SKT, KT at arrivals' },
  { country: 'China', zones: ['Asia/Shanghai'], plugs: 'Type A, C, I', currency: 'Yuan (¥)', tipping: 'Not done', emergency: '110, 120', sim: 'China Mobile, eSIM with roaming for blocked apps' },
  { country: 'Hong Kong', zones: ['Asia/Hong_Kong'], plugs: 'Type G', currency: 'Hong Kong dollar (HK$)', tipping: '10% often added', emergency: '999', sim: 'CSL, 3, SmarTone' },
  { country: 'Australia', zones: ['Australia/Sydney', 'Australia/Melbourne', 'Australia/Brisbane', 'Australia/Perth', 'Australia/Adelaide'], plugs: 'Type I', currency: 'Australian dollar (A$)', tipping: 'Not expected', emergency: '000', sim: 'Telstra, Optus, Vodafone' },
  { country: 'New Zealand', zones: ['Pacific/Auckland'], plugs: 'Type I', currency: 'NZ dollar (NZ$)', tipping: 'Not expected', emergency: '111', sim: 'One NZ, Spark, 2degrees' },
  { country: 'United States', zones: ['America/New_York', 'America/Chicago', 'America/Denver', 'America/Los_Angeles', 'America/Phoenix', 'Pacific/Honolulu'], names: ['USA', 'US'], plugs: 'Type A, B', currency: 'US dollar ($)', tipping: '18 to 22% in restaurants', emergency: '911', sim: 'eSIM, T-Mobile, AT&T' },
  { country: 'Canada', zones: ['America/Toronto', 'America/Vancouver', 'America/Montreal'], plugs: 'Type A, B', currency: 'Canadian dollar (C$)', tipping: '15 to 20%', emergency: '911', sim: 'Rogers, Bell, Telus' },
  { country: 'Mexico', zones: ['America/Mexico_City', 'America/Cancun'], plugs: 'Type A, B', currency: 'Peso (MX$)', tipping: '10 to 15%', emergency: '911', sim: 'Telcel, AT&T' },
  { country: 'Morocco', zones: ['Africa/Casablanca'], plugs: 'Type C, E', currency: 'Dirham (MAD)', tipping: '10%', emergency: '19 police, 15 ambulance', sim: 'Maroc Telecom, Orange, Inwi at arrivals' },
  { country: 'South Africa', zones: ['Africa/Johannesburg'], plugs: 'Type M, N, C', currency: 'Rand (R)', tipping: '10 to 15%', emergency: '112 or 10111', sim: 'Vodacom, MTN' },
  { country: 'Kenya', zones: ['Africa/Nairobi'], plugs: 'Type G', currency: 'Kenyan shilling (KSh)', tipping: '10%', emergency: '999 or 112', sim: 'Safaricom' },
  { country: 'Mauritius', zones: ['Indian/Mauritius'], plugs: 'Type C, G', currency: 'Mauritian rupee (Rs)', tipping: '10%', emergency: '112', sim: 'my.t, Emtel' },
  { country: 'Seychelles', zones: ['Indian/Mahe'], plugs: 'Type G', currency: 'Seychelles rupee (SR)', tipping: 'Service often added', emergency: '999', sim: 'Airtel, Cable & Wireless' },
];

export function arrivalInfo(country?: string | null, zone?: string | null): ArrivalInfo | null {
  const c = (country ?? '').trim().toLowerCase();
  if (c) {
    const hit = ARRIVAL.find((a) => a.country.toLowerCase() === c || a.names?.some((n) => n.toLowerCase() === c));
    if (hit) return localArrival(hit);
  }
  if (zone) {
    const hit = ARRIVAL.find((a) => a.zones.includes(zone));
    return hit ? localArrival(hit) : null;
  }
  return null;
}

/** The chips in the app's language, at call time (country stays English: it's also used for partner links). */
function localArrival(a: ArrivalInfo): ArrivalInfo {
  return {
    country: a.country,
    plugs: a.plugs.startsWith('Type ') ? t('Type {letters}', { letters: a.plugs.slice(5) }) : t(a.plugs),
    currency: t(a.currency),
    tipping: t(a.tipping),
    emergency: t(a.emergency),
    sim: t(a.sim),
  };
}

// ---------- what you're flying over ----------

/**
 * Big cities under the long-haul routes that the airport list doesn't cover, so the time dial doesn't call the middle
 * of India or Iran "open water" (Oliver 11 Dec: "over open water" with the plane over India).
 */
const OVERFLIGHT: [number, number, string][] = [
  [17.385, 78.4867, 'Hyderabad'], [12.9716, 77.5946, 'Bengaluru'], [13.0827, 80.2707, 'Chennai'], [22.5726, 88.3639, 'Kolkata'],
  [23.0225, 72.5714, 'Ahmedabad'], [21.1458, 79.0882, 'Nagpur'], [26.9124, 75.7873, 'Jaipur'], [26.8467, 80.9462, 'Lucknow'],
  [25.3176, 82.9739, 'Varanasi'], [23.2599, 77.4126, 'Bhopal'], [20.2961, 85.8245, 'Bhubaneswar'], [18.5204, 73.8567, 'Pune'],
  [15.3173, 75.7139, 'Hubballi'], [9.9312, 76.2673, 'Kochi'], [24.8607, 67.0011, 'Karachi'], [31.5204, 74.3587, 'Lahore'],
  [33.6844, 73.0479, 'Islamabad'], [30.1798, 66.975, 'Quetta'], [34.5553, 69.2075, 'Kabul'], [31.6289, 65.7372, 'Kandahar'],
  [35.6892, 51.389, 'Tehran'], [32.6546, 51.668, 'Isfahan'], [29.5918, 52.5837, 'Shiraz'], [36.2605, 59.6168, 'Mashhad'],
  [30.2839, 57.0834, 'Kerman'], [29.4963, 60.8629, 'Zahedan'], [38.08, 46.2919, 'Tabriz'], [33.3152, 44.3661, 'Baghdad'],
  [36.191, 44.0092, 'Erbil'], [39.9334, 32.8597, 'Ankara'], [38.4237, 27.1428, 'Izmir'], [37.0662, 37.3833, 'Gaziantep'],
  [39.7767, 30.5206, 'Eskisehir'], [41.7151, 44.8271, 'Tbilisi'], [40.4093, 49.8671, 'Baku'], [40.1792, 44.4991, 'Yerevan'],
  [41.2995, 69.2401, 'Tashkent'], [37.9601, 58.3261, 'Ashgabat'], [43.222, 76.8512, 'Almaty'], [38.5598, 68.787, 'Dushanbe'],
  [24.7136, 46.6753, 'Riyadh'], [21.4858, 39.1925, 'Jeddah'], [26.4207, 50.0888, 'Dammam'], [15.3694, 44.191, "Sana'a"],
  [23.8103, 90.4125, 'Dhaka'], [22.3569, 91.7832, 'Chittagong'], [16.8409, 96.1735, 'Yangon'], [21.9588, 96.0891, 'Mandalay'],
  [18.7883, 98.9853, 'Chiang Mai'], [17.9757, 102.6331, 'Vientiane'], [11.5564, 104.9282, 'Phnom Penh'], [27.4728, 89.639, 'Thimphu'],
  [44.4268, 26.1025, 'Bucharest'], [42.6977, 23.3219, 'Sofia'], [47.4979, 19.0402, 'Budapest'], [44.7866, 20.4489, 'Belgrade'],
  [48.2082, 16.3738, 'Vienna'], [50.0755, 14.4378, 'Prague'], [52.2297, 21.0122, 'Warsaw'], [50.4501, 30.5234, 'Kyiv'],
  [46.4825, 30.7233, 'Odesa'], [45.0355, 38.9753, 'Krasnodar'], [47.2357, 39.7015, 'Rostov-on-Don'], [55.7558, 37.6173, 'Moscow'],
];

/** "near Tehran" when there's an airport or big city within 350 km, otherwise "over open water" (mostly sea then) */
export function overPlace(lat: number, lng: number): string {
  const a = nearestAirport(lat, lng, 350);
  let best: { d: number; city: string } | null = a ? { d: kmBetween(lat, lng, a.lat, a.lng), city: a.name.split(',')[0].replace(/ (International )?Airport$/i, '') } : null;
  for (const [la, ln, city] of OVERFLIGHT) {
    const d = kmBetween(lat, lng, la, ln);
    if (d < 350 && (!best || d < best.d)) best = { d, city };
  }
  if (!best) return t('over open water');
  return t('near {city}', { city: best.city });
}

function kmBetween(a: number, b: number, c: number, d: number): number {
  const r = Math.PI / 180;
  const x = Math.sin(((c - a) * r) / 2) ** 2 + Math.cos(a * r) * Math.cos(c * r) * Math.sin(((d - b) * r) / 2) ** 2;
  return 12742 * Math.asin(Math.min(1, Math.sqrt(x)));
}

// ---------- taxi card: the hotel in the local language ----------

// The country -> language map and the hand-written "Please take me to" lines live in lib/localLanguage.ts
export { localLangFor, takeMeTo, isLatinScript } from './localLanguage';

export interface LocalName {
  lang: string;
  name: string | null;
  address: string | null;
}

const LN_KEY = 'stayodds_local_name_v3';
const TABLE_KEY = 'stayodds_local_names_table_v2';
const TABLE_TTL = 3 * 24 * 3600_000;

type TableRow = { lang?: string; name?: string | null; address?: string | null };
let tableMemo: Promise<Record<string, TableRow>> | null = null;

/**
 * The per-hotel local names worked out on the website side (data/hotel-local-names.json, made once from
 * OpenStreetMap by scripts/fill_hotel_local_names.py, also merged into app-tables.json as hotel_local_names).
 * Read first, so most hotels need no map lookup from the phone at all. Kept for 3 days.
 */
export async function localNamesTable(): Promise<Record<string, TableRow>> {
  if (tableMemo) return tableMemo;
  tableMemo = (async () => {
    let stale: Record<string, TableRow> | null = null;
    try {
      const raw = await AsyncStorage.getItem(TABLE_KEY);
      if (raw) {
        const x = JSON.parse(raw) as { at: number; v: Record<string, TableRow> };
        if (Date.now() - x.at < TABLE_TTL) return x.v;
        stale = x.v;
      }
    } catch {}
    try {
      const r = await fetch(`${BRAND.liveApiBaseUrl}/data/hotel-local-names.json`, { headers: { Accept: 'application/json' } });
      if (r.ok) {
        const j = await r.json();
        const v = (j && typeof j === 'object' && j.hotels && typeof j.hotels === 'object' ? j.hotels : j) as Record<string, TableRow>;
        AsyncStorage.setItem(TABLE_KEY, JSON.stringify({ at: Date.now(), v })).catch(() => undefined);
        return v;
      }
    } catch {}
    tableMemo = null; // try again next time
    return stale ?? {};
  })();
  return tableMemo;
}

// OpenStreetMap asks for at most one request a second from each app
let osmNext = 0;
async function osmJson(url: string): Promise<any> {
  const wait = osmNext - Date.now();
  osmNext = Math.max(Date.now(), osmNext) + 1100;
  if (wait > 0) await new Promise((r) => setTimeout(r, wait));
  const r = await fetch(url, { headers: UA });
  return r.ok ? r.json() : null;
}

const NON_LATIN = /[^\u0000-ɏ]/;
function fold(s: string): string {
  let x = s;
  try {
    x = x.normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  } catch {}
  return x.toLowerCase().replace(/[^0-9a-z\u00C0-\uFFFF]+/g, ' ').trim();
}
const SKIP_WORDS = new Set(['the', 'hotel', 'hotels', 'resort', 'resorts', 'spa', 'and', 'by', 'at', 'of', 'suites', 'villas', 'collection', 'residences', 'lodge', 'boutique']);

const HOTEL_TYPES = new Set(['hotel', 'resort', 'guest_house', 'motel', 'chalet', 'apartment', 'hostel']);
const NUMBER_FIRST = new Set(['fr', 'en', 'ar', 'he', 'th', 'vi', 'ms', 'id', 'tl', 'hi', 'ja', 'zh', 'ko', 'km', 'lo']);

/**
 * Is this OpenStreetMap place really the hotel? It must be mapped as a hotel (not the lagoon, spa, restaurant or car
 * park next to it: "The Retreat at Blue Lagoon" must not become "Bláa lónið"), and either share at least half of the
 * name's real words or sit within 300 m. Same rules as scripts/fill_hotel_local_names.py on the website side.
 */
function distM(p: any, h: { lat: number; lng: number }): number {
  const lat = Number(p?.lat);
  const lon = Number(p?.lon);
  if (!Number.isFinite(lat) || !Number.isFinite(lon)) return Infinity;
  const dy = (lat - h.lat) * 111_000;
  const dx = (lon - h.lng) * 111_000 * Math.cos((h.lat * Math.PI) / 180);
  return Math.hypot(dx, dy);
}

function isTheHotel(p: any, h: { name: string; lat: number; lng: number }): boolean {
  if (!p || p.error) return false;
  const cat = p.category ?? p.class;
  if (!((cat === 'tourism' && HOTEL_TYPES.has(p.type)) || (cat === 'building' && p.type === 'hotel'))) return false;
  const words = fold(h.name).split(' ').filter((w) => w.length >= 3 && !SKIP_WORDS.has(w));
  const nd = (p.namedetails ?? {}) as Record<string, string>;
  const names = Object.keys(nd)
    .filter((k) => k.startsWith('name') || k === 'int_name')
    .map((k) => fold(String(nd[k])))
    .join(' | ');
  if (words.length && words.filter((w) => names.includes(w)).length * 2 >= words.length) return true;
  return distM(p, h) < 300;
}

/** How much of our name the map's name for this place has, 0 to 1. */
function nameShare(p: any, h: { name: string }): number {
  const words = fold(h.name).split(' ').filter((w) => w.length >= 3 && !SKIP_WORDS.has(w));
  const nd = (p?.namedetails ?? {}) as Record<string, string>;
  const names = Object.keys(nd)
    .filter((k) => k.startsWith('name') || k === 'int_name')
    .map((k) => fold(String(nd[k])))
    .join(' | ');
  return words.length ? words.filter((w) => names.includes(w)).length / words.length : 0;
}

/** One of the map's names has exactly our name's real words, so it is this hotel even when our pin is a few hundred metres
 *  out. Both ways, or Four Seasons Bogotá became its sister hotel Casa Medina (29 Dec 2026). */
function sameName(p: any, h: { name: string }): boolean {
  const words = (x: string) => fold(x).split(' ').filter((w) => w.length >= 2 && !SKIP_WORDS.has(w)).sort().join(' ');
  const ours = words(h.name);
  const nd = (p?.namedetails ?? {}) as Record<string, string>;
  return !!ours && Object.keys(nd).some((k) => (k.startsWith('name') || k === 'int_name') && words(String(nd[k])) === ours);
}

/**
 * The hotel's own name in the local language, only when the map really has one: name:<lang> when it differs from
 * the English; for other scripts the plain name when it is written in that script; for Latin-script languages the
 * plain name when the map also lists a different English one, or when it is the same name with its local letters
 * (Hotel Ranga -> Hotel Rangá). Never a translation.
 */
function localNameFrom(nd: Record<string, string> | undefined, lang: string, english: string, traditional: boolean): string | null {
  if (!nd) return null;
  const keys = lang === 'zh' ? (traditional ? ['name:zh-Hant', 'name:zh_Hant', 'name:zh-HK', 'name:zh-TW', 'name:zh'] : ['name:zh-Hans', 'name:zh_Hans', 'name:zh']) : lang === 'no' ? ['name:no', 'name:nb'] : [`name:${lang}`];
  let cand: string | null = null;
  for (const k of keys) {
    if (nd[k]) {
      cand = nd[k];
      break;
    }
  }
  const base = nd.name;
  if (!cand && base) {
    if (!isLatinScript(lang)) cand = NON_LATIN.test(base) ? base : null;
    else if (nd['name:en'] && nd['name:en'].trim().toLowerCase() !== base.trim().toLowerCase()) cand = base;
    else if (fold(base) === fold(english) && base.trim() !== english.trim()) cand = base;
  }
  if (!cand) return null;
  cand = cand.trim();
  if (cand.toLowerCase() === english.trim().toLowerCase()) return null;
  if (!isLatinScript(lang) && !NON_LATIN.test(cand)) return null;
  return cand;
}

function addressFrom(ad: Record<string, string> | undefined, lang: string): string | null {
  if (!ad) return null;
  const hn = ad.house_number;
  const street = ad.road ? (hn ? (NUMBER_FIRST.has(lang) ? `${hn} ${ad.road}` : `${ad.road} ${hn}`) : ad.road) : null;
  const parts = [street, ad.suburb ?? ad.quarter ?? ad.neighbourhood, ad.city_district ?? ad.district, ad.city ?? ad.town ?? ad.village ?? ad.municipality ?? ad.county ?? ad.state].filter(Boolean) as string[];
  return Array.from(new Set(parts)).join(', ') || null;
}

/**
 * The hotel's name and street address in the local language, for the taxi card. In this order: the website's
 * per-hotel table, then OpenStreetMap from the phone (once per hotel, cached for good). null when English is the
 * local language or nothing was found. The name is null unless the map has a real local name for this hotel.
 */
export async function localHotelName(h: { id: string; name: string; location?: string; country?: string; lat: number; lng: number }): Promise<LocalName | null> {
  const lang = localLangFor(h.country, h.location);
  if (!lang) return null;
  const key = `${LN_KEY}:${h.id}`;
  // what this phone found before. The website's table still goes first: kept for good, an address found once stayed even
  // after ours was corrected (Capella Bangkok had its English name and another street, 29 Dec 2026)
  let hit: LocalName | null = null;
  try {
    const raw = await AsyncStorage.getItem(key);
    if (raw) hit = JSON.parse(raw) as LocalName;
  } catch {}
  // 1. the website's table (not waited for long when there is an answer already: a taxi is waiting)
  try {
    const table = localNamesTable();
    const row = (await (hit ? Promise.race([table, new Promise<Record<string, TableRow>>((ok) => setTimeout(() => ok({}), 2500))]) : table))[h.id];
    if (row && (row.name || row.address)) {
      const out: LocalName = { lang: row.lang || lang, name: row.name && row.name !== h.name ? row.name : null, address: row.address || null };
      AsyncStorage.setItem(key, JSON.stringify(out)).catch(() => undefined);
      return out;
    }
  } catch {}
  if (hit) return hit;
  // 2. OpenStreetMap from the phone
  if (!Number.isFinite(h.lat) || !Number.isFinite(h.lng)) return null;
  try {
    const traditional = usesTraditionalChinese(h.country);
    const al = lang === 'zh' && traditional ? 'zh-Hant,zh' : lang;
    // the hotel itself: search near its own coordinates (a 0.03° box), asking for every name it has
    const box = `${h.lng - 0.03},${h.lat + 0.03},${h.lng + 0.03},${h.lat - 0.03}`;
    const q = encodeURIComponent(h.name.replace(/^The\s+/i, ''));
    const j = await osmJson(`https://nominatim.openstreetmap.org/search?q=${q}&format=jsonv2&namedetails=1&addressdetails=1&limit=3&bounded=1&viewbox=${box}&accept-language=${al}`);
    const p = Array.isArray(j) ? j.find((x: any) => isTheHotel(x, h)) ?? null : null;
    let name = localNameFrom(p?.namedetails, lang, h.name, traditional);
    // The street only ever comes from the hotel's own entry on the map. The road nearest to our pin is a guess, and a taxi
    // driver reads this: The St. Regis Bali said "Mayaloka Residence III", the houses next door (29 Dec 2026). A hotel that
    // isn't on the map gets its district and town. Same rule as scripts/fill_hotel_local_names.py on the website side.
    let ad: Record<string, string> | undefined = p && (sameName(p, h) || (distM(p, h) < 300 && nameShare(p, h) >= 0.5)) ? p.address : undefined;
    if (!ad?.road) {
      const rj = await osmJson(`https://nominatim.openstreetmap.org/reverse?lat=${h.lat}&lon=${h.lng}&format=jsonv2&zoom=18&addressdetails=1&namedetails=1&accept-language=${al}`);
      const same = rj && isTheHotel(rj, h) && nameShare(rj, h) >= 0.5; // not the hotel next door
      if (!name && same) name = localNameFrom(rj.namedetails, lang, h.name, traditional);
      if (same && !ad) ad = rj.address;
      if (!ad) {
        const { road: _road, house_number: _number, ...area } = (rj?.address ?? p?.address ?? {}) as Record<string, string>;
        ad = area;
      }
    }
    const address = addressFrom(ad, lang);
    if (!name && !address) return null;
    const out: LocalName = { lang, name, address };
    AsyncStorage.setItem(key, JSON.stringify(out)).catch(() => undefined);
    return out;
  } catch {
    return null;
  }
}

// ---------- bedside: sunrise and tomorrow ----------

export interface Tomorrow {
  sunrise: string | null;
  maxC: number | null;
  minC: number | null;
  rainPct: number | null;
  code: number | null;
}

const TM_KEY = 'stayodds_tomorrow_v1';

export async function tomorrowWeather(lat: number, lng: number): Promise<Tomorrow | null> {
  const cell = `${TM_KEY}:${lat.toFixed(1)},${lng.toFixed(1)}`;
  try {
    const hit = await AsyncStorage.getItem(cell);
    if (hit) {
      const x = JSON.parse(hit) as { at: number; v: Tomorrow };
      if (Date.now() - x.at < 3 * 3600_000) return x.v;
    }
  } catch {}
  try {
    const r = await fetch(
      `https://api.open-meteo.com/v1/forecast?latitude=${lat.toFixed(2)}&longitude=${lng.toFixed(2)}&daily=sunrise,temperature_2m_max,temperature_2m_min,precipitation_probability_max,weather_code&timezone=auto&forecast_days=2`,
      { headers: UA }
    );
    if (!r.ok) return null;
    const j = await r.json();
    const d = j?.daily;
    const v: Tomorrow = {
      sunrise: typeof d?.sunrise?.[1] === 'string' ? d.sunrise[1].slice(11, 16) : null,
      maxC: typeof d?.temperature_2m_max?.[1] === 'number' ? Math.round(d.temperature_2m_max[1]) : null,
      minC: typeof d?.temperature_2m_min?.[1] === 'number' ? Math.round(d.temperature_2m_min[1]) : null,
      rainPct: typeof d?.precipitation_probability_max?.[1] === 'number' ? d.precipitation_probability_max[1] : null,
      code: typeof d?.weather_code?.[1] === 'number' ? d.weather_code[1] : null,
    };
    AsyncStorage.setItem(cell, JSON.stringify({ at: Date.now(), v })).catch(() => undefined);
    return v;
  } catch {
    return null;
  }
}

export function weatherWords(code: number | null): { label: string; icon: string } {
  if (code == null) return { label: '', icon: 'partly-sunny' };
  if (code === 0) return { label: t('Clear skies'), icon: 'sunny' };
  if (code <= 2) return { label: t('Partly cloudy'), icon: 'partly-sunny' };
  if (code === 3) return { label: t('Cloudy'), icon: 'cloudy' };
  if (code <= 48) return { label: t('Fog'), icon: 'cloud' };
  if (code <= 67 || (code >= 80 && code <= 82)) return { label: t('Rain'), icon: 'rainy' };
  if (code <= 77 || code === 85 || code === 86) return { label: t('Snow'), icon: 'snow' };
  return { label: t('Storms'), icon: 'thunderstorm' };
}


/**
 * Find an address or place by what was typed (the trip journal's "Add an address", Oliver 18 Dec: a Northern Lights
 * tour's meeting point in Tromsø wasn't in the nearby list). OpenStreetMap's free search, one call, results near
 * the trip's hotel first when we know where that is.
 */
export async function findAddress(q: string, near?: { lat: number; lng: number }): Promise<{ name: string; address: string; lat: number; lng: number }[]> {
  const text = q.trim();
  if (text.length < 3) return [];
  const box = near ? `&viewbox=${near.lng - 0.6},${near.lat + 0.4},${near.lng + 0.6},${near.lat - 0.4}` : '';
  try {
    const j = await osmJson(`https://nominatim.openstreetmap.org/search?q=${encodeURIComponent(text)}&format=jsonv2&addressdetails=1&limit=6${box}&accept-language=en`);
    if (!Array.isArray(j)) return [];
    return j
      .map((r: any) => {
        const lat = Number(r?.lat), lng = Number(r?.lon);
        const full = String(r?.display_name || '');
        const parts = full.split(', ');
        const name = String(r?.name || parts[0] || text);
        return { name, address: parts.slice(r?.name ? 1 : 0, 5).join(', '), lat, lng };
      })
      .filter((x) => Number.isFinite(x.lat) && Number.isFinite(x.lng));
  } catch {
    return [];
  }
}
