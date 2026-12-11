import AsyncStorage from '@react-native-async-storage/async-storage';
import { nearestAirport, zoneOffsetMinutes } from './airports';
import { t } from './i18n';

/**
 * Small, free travel helpers for the fold boards (Oliver 11 Dec: "build them all in"):
 * - jetLagPlan: a two-line plan from the time zones alone (no data, no cost)
 * - arrivalInfo: plugs, money, tipping, emergency number, SIM, kept in the app so it works before you're online
 * - overPlace: what the plane is flying over, from the bundled airport list
 * - localHotelName: the hotel's name and address in the local script for a taxi driver (OpenStreetMap Nominatim, free,
 *   once per hotel, cached for good)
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
  const firstDay =
    direction === 'east'
      ? t('Get outside in the morning light, no coffee after 14:00, bed by 22:00 local time')
      : t('Get outside in the late afternoon light and stay up until at least 21:00 local time');
  return { shiftHours: shift, direction, onBoard, firstDay };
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

/** "near Tehran" when there's an airport within 350 km, otherwise "over the sea" (it's mostly sea when there isn't) */
export function overPlace(lat: number, lng: number): string {
  const a = nearestAirport(lat, lng, 350);
  if (!a) return t('over open water');
  const city = a.name.split(',')[0].replace(/ (International )?Airport$/i, '');
  return t('near {city}', { city });
}

// ---------- taxi card: the hotel in the local script ----------

const LANG: Record<string, string> = {
  thailand: 'th', japan: 'ja', china: 'zh', 'hong kong': 'zh', taiwan: 'zh', 'south korea': 'ko', korea: 'ko',
  'united arab emirates': 'ar', uae: 'ar', qatar: 'ar', oman: 'ar', 'saudi arabia': 'ar', egypt: 'ar', morocco: 'ar', jordan: 'ar',
  greece: 'el', russia: 'ru', vietnam: 'vi', israel: 'he', cambodia: 'km', laos: 'lo', 'sri lanka': 'si', india: 'hi', georgia: 'ka', armenia: 'hy',
  türkiye: 'tr', turkey: 'tr', indonesia: 'id', malaysia: 'ms', maldives: 'dv',
};

export interface LocalName {
  lang: string;
  name: string | null;
  address: string | null;
}

const LN_KEY = 'stayodds_local_name_v1';

export function localLangFor(country?: string | null): string | null {
  return LANG[(country ?? '').trim().toLowerCase()] ?? null;
}

/** The hotel's name and street address in the local language, from OpenStreetMap. null when there's no local script
 *  to show (the English is fine) or nothing was found. */
export async function localHotelName(h: { id: string; name: string; location?: string; country?: string; lat: number; lng: number }): Promise<LocalName | null> {
  const lang = localLangFor(h.country);
  if (!lang) return null;
  const key = `${LN_KEY}:${h.id}`;
  try {
    const hit = await AsyncStorage.getItem(key);
    if (hit) return JSON.parse(hit) as LocalName;
  } catch {}
  try {
    // the hotel itself: search near its own coordinates (a 0.03° box), asking for every name it has
    const box = `${h.lng - 0.03},${h.lat + 0.03},${h.lng + 0.03},${h.lat - 0.03}`;
    const q = encodeURIComponent(h.name.replace(/^The\s+/i, ''));
    const r = await fetch(`https://nominatim.openstreetmap.org/search?q=${q}&format=jsonv2&namedetails=1&addressdetails=1&limit=1&bounded=1&viewbox=${box}&accept-language=${lang}`, { headers: UA });
    const j = r.ok ? await r.json() : [];
    const p = Array.isArray(j) ? j[0] : null;
    let name: string | null = p?.namedetails?.[`name:${lang}`] ?? (p?.namedetails?.name && /[^\u0000-ɏ]/.test(p.namedetails.name) ? p.namedetails.name : null);
    let address: string | null = null;
    // the street and district in the local language from the coordinates (works even when the hotel isn't on the map)
    const rv = await fetch(`https://nominatim.openstreetmap.org/reverse?lat=${h.lat}&lon=${h.lng}&format=jsonv2&zoom=17&addressdetails=1&accept-language=${lang}`, { headers: UA });
    const rj = rv.ok ? await rv.json() : null;
    const ad = rj?.address ?? p?.address;
    if (ad) {
      const parts = [ad.road, ad.suburb ?? ad.quarter ?? ad.neighbourhood, ad.city_district ?? ad.district, ad.city ?? ad.town ?? ad.state].filter(Boolean);
      address = Array.from(new Set(parts)).join(', ') || null;
    }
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
      `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lng}&daily=sunrise,temperature_2m_max,temperature_2m_min,precipitation_probability_max,weather_code&timezone=auto&forecast_days=2`,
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
