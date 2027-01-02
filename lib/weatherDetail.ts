import { router } from 'expo-router';
import { yearsBack } from './dateLimits';
import { deviceRegion } from './deviceCurrency';
import { stopWeather, todayIso, type DayWx, type StopWx } from './packing';
import { addDaysIso } from './tripExport';
import { usesFahrenheit } from './temperature';

/**
 * The full weather page for a trip (Oliver 14 Dec: "make something that looks like Apple Weather... sunset and sunrise
 * help with planning"). Everything comes from Open-Meteo, free and keyless, as the trip card already did: the forecast
 * when a stay is within about 16 days (with each hour, sunrise, sunset, wind and the conditions right now), and for a
 * stay further off the 10-year average for those dates plus last year's sunrise and sunset (they barely move).
 */
export type WxStopInput = { key: string; name: string; lat: number; lng: number; checkIn: string; checkOut: string; /** the hotel you stay at there */ hotel?: string; hotelId?: string; brand?: string; /** a place you fly to or through, not a stay: "LO 1285 lands 18:25" */ flight?: string };

export type HourWx = { time: string; temp: number; code: number; rain: number; isDay: boolean; uv: number; humidity: number; visibility: number; /** km/h */ wind: number; windDir: number; /** rain that hour, mm */ mm: number };
export type DayDetail = DayWx & {
  sunrise?: string;
  sunset?: string;
  /** seconds of daylight */
  daylight?: number;
  /** km/h */
  wind?: number;
  gusts?: number;
  windDir?: number;
  feelsMax?: number;
  /** rain expected that day, mm */
  mm?: number;
  /** seconds of sunshine */
  sunshine?: number;
  /** fresh snow expected that day, cm */
  snowCm?: number;
  /** above the Arctic or Antarctic circle: the sun never rises (polar night) or never sets (midnight sun) that day.
   *  Open-Meteo then gives 0 or 24 hours of daylight and a "sunrise" and "sunset" of midnight (Oliver 17 Dec, Tromsø:
   *  "the sun rises at 00:00 and sets at 00:00") */
  polar?: 'night' | 'day';
};
/** snow lying on the ground (Oliver 17 Dec: Tromsø showed rain and nothing said there was already snow there) */
export type SnowWx = {
  /** cm on the ground: the forecast's deepest over the stay, or last year's on the same dates */
  depthCm: number;
  /** from last year's same dates, the stay being too far off */
  usual: boolean;
  /** fresh snow expected over the stay, cm (forecast only) */
  freshCm?: number;
};
/** the sea off the hotel: none inland */
export type SeaWx = {
  temp: number;
  /** highest waves over the stay, metres */
  waves?: number;
  /** from last year's same dates, the stay being too far off */
  usual: boolean;
  /** the tide through the first day shown (today during the stay), metres against mean sea level: forecast only */
  tide?: { time: string; h: number }[];
  /** the tide shown is today's, as a guide to the pattern there: the stay is too far off for its own tides */
  tideGuide?: boolean;
};
/** air quality over the next days: the European index in Europe, the US one elsewhere */
export type PollenLevel = 'None' | 'Low' | 'Moderate' | 'High' | 'Very high';
export type AirWx = {
  aqi: number;
  scale: 'eu' | 'us';
  /** the worst pollen, when there's enough to notice */
  pollen?: { kind: string; level: 'Low' | 'Moderate' | 'High' | 'Very high' };
  /** grass, tree and weed pollen, 0 to 4 (Europe only; Oliver 17 Dec, from Google Weather's pollen rings) */
  pollenGroups?: { grass: number; tree: number; weed: number };
};
/** grains per m³ to a 0 (none) to 4 (very high) step */
export const pollenStep = (g: number) => (g >= 200 ? 4 : g >= 50 ? 3 : g >= 20 ? 2 : g >= 1 ? 1 : 0);
export type NowWx = { temp: number; feels: number; humidity: number; wind: number; gusts: number; windDir: number; code: number; isDay: boolean; time: string };
export type StopDetail = {
  input: WxStopInput;
  wx: StopWx;
  days: DayDetail[];
  hours: HourWx[];
  now?: NowWx;
  /** the place's offset from UTC, seconds */
  offsetSec: number;
  /** the stay has started: the page shows the weather right now */
  underway: boolean;
  sea?: SeaWx;
  air?: AirWx;
  /** rain over the next two hours in 15-minute steps, during the stay */
  soon?: { time: string; mm: number }[];
  /** the usual high for the forecast days, from the last five years, to say how they compare */
  normalMax?: number;
  snow?: SnowWx;
};

const UA = { 'User-Agent': 'StayOdds/1.4 (travel app)', Accept: 'application/json' };
const num = (v: unknown, d = 0) => (typeof v === 'number' && Number.isFinite(v) ? v : d);
const memo = new Map<string, { at: number; v: StopDetail | null }>();
const lastYear = (iso: string, y = 1) => `${Number(iso.slice(0, 4)) - y}${iso.slice(4)}`.replace(/-02-29$/, '-02-28');
const inEurope = (lat: number, lng: number) => lat > 34 && lat < 72 && lng > -25 && lng < 45;
/** polar night or midnight sun from the day's daylight (seconds) */
const polarOf = (daylight: unknown, rise?: string, set?: string): 'night' | 'day' | undefined => {
  if (typeof daylight !== 'number') return undefined;
  if (daylight <= 60) return 'night';
  if (daylight >= 86340) return 'day';
  return rise && set && rise === set ? (daylight > 43200 ? 'day' : 'night') : undefined;
};
const getJson = async (url: string) => {
  try {
    const r = await fetch(url, { headers: UA });
    return r.ok ? await r.json() : null;
  } catch {
    return null;
  }
};

/** the sea temperature and waves off the hotel (Open-Meteo Marine): the forecast when close, else last year's same dates */
async function seaFor(s: WxStopInput, from: string, last: string, today: string): Promise<SeaWx | undefined> {
  const soon = from <= addDaysIso(today, 7);
  const a = soon ? from : lastYear(from);
  const lastIn = soon ? (last < addDaysIso(today, 7) ? last : addDaysIso(today, 7)) : lastYear(last);
  const b = daysBetweenIso(a, lastIn) > 13 ? addDaysIso(a, 13) : lastIn;
  const j = await getJson(
    `https://marine-api.open-meteo.com/v1/marine?latitude=${s.lat}&longitude=${s.lng}&timezone=auto&start_date=${a}&end_date=${b}&hourly=sea_surface_temperature${soon ? ',sea_level_height_msl' : ''}&daily=wave_height_max`
  );
  const temps = ((j?.hourly?.sea_surface_temperature as (number | null)[] | undefined) || []).filter((v): v is number => typeof v === 'number');
  if (!temps.length) return undefined;
  const waves = ((j?.daily?.wave_height_max as (number | null)[] | undefined) || []).filter((v): v is number => typeof v === 'number');
  // tides can't be carried over from last year (they follow the moon), so only within the forecast
  let tide: SeaWx['tide'];
  if (soon) {
    const times = (j?.hourly?.time as string[] | undefined) || [];
    const lv = (j?.hourly?.sea_level_height_msl as (number | null)[] | undefined) || [];
    const day = (from < today ? today : from).slice(0, 10);
    const pts = times.map((time, i) => ({ time, h: lv[i] })).filter((p): p is { time: string; h: number } => p.time.startsWith(day) && typeof p.h === 'number');
    if (pts.length >= 20 && Math.max(...pts.map((p) => p.h)) - Math.min(...pts.map((p) => p.h)) >= 0.05) tide = pts;
  }
  // a stay further off still shows the tides there (Oliver 14 Dec: "where is the tide information when you're by the
  // beach in Koh Samui?"): today's, as a guide to how high the water goes and how often, until its own week comes
  let tideGuide = false;
  if (!tide) {
    const g = await getJson(`https://marine-api.open-meteo.com/v1/marine?latitude=${s.lat}&longitude=${s.lng}&timezone=auto&start_date=${today}&end_date=${today}&hourly=sea_level_height_msl`).catch(() => null);
    const times = (g?.hourly?.time as string[] | undefined) || [];
    const lv = (g?.hourly?.sea_level_height_msl as (number | null)[] | undefined) || [];
    const pts = times.map((time, i) => ({ time, h: lv[i] })).filter((p): p is { time: string; h: number } => typeof p.h === 'number');
    if (pts.length >= 20 && Math.max(...pts.map((p) => p.h)) - Math.min(...pts.map((p) => p.h)) >= 0.05) {
      tide = pts;
      tideGuide = true;
    }
  }
  return { temp: temps.reduce((x, y) => x + y, 0) / temps.length, waves: waves.length ? Math.max(...waves) : undefined, usual: !soon, tide, tideGuide };
}

/** air quality and pollen for a stay within the next five days (the air-quality forecast goes no further) */
async function airFor(s: WxStopInput, from: string, last: string, today: string): Promise<AirWx | undefined> {
  if (from > addDaysIso(today, 4)) return undefined;
  const eu = inEurope(s.lat, s.lng);
  const b = last < addDaysIso(today, 4) ? last : addDaysIso(today, 4);
  const pollen = ['grass_pollen', 'birch_pollen', 'alder_pollen', 'olive_pollen', 'ragweed_pollen', 'mugwort_pollen'];
  const j = await getJson(
    `https://air-quality-api.open-meteo.com/v1/air-quality?latitude=${s.lat}&longitude=${s.lng}&timezone=auto&start_date=${from}&end_date=${b}` +
      `&hourly=${eu ? `european_aqi,${pollen.join(',')}` : 'us_aqi'}`
  );
  const h = j?.hourly;
  const vals = ((h?.[eu ? 'european_aqi' : 'us_aqi'] as (number | null)[] | undefined) || []).filter((v): v is number => typeof v === 'number');
  if (!vals.length) return undefined;
  // the usual day, not the one worst hour
  const sorted = [...vals].sort((x, y) => x - y);
  const aqi = Math.round(sorted[Math.floor(sorted.length * 0.75)]);
  let worst: AirWx['pollen'];
  if (eu) {
    let top = 0;
    let kind = '';
    for (const k of pollen) {
      const m = Math.max(0, ...(((h?.[k] as (number | null)[] | undefined) || []).filter((v): v is number => typeof v === 'number')));
      if (m > top) {
        top = m;
        kind = k.replace('_pollen', '');
      }
    }
    if (top >= 10) worst = { kind, level: top >= 200 ? 'Very high' : top >= 50 ? 'High' : top >= 20 ? 'Moderate' : 'Low' };
  }
  const peak = (keys: string[]) =>
    Math.max(0, ...keys.flatMap((k) => ((h?.[k] as (number | null)[] | undefined) || []).filter((v): v is number => typeof v === 'number')));
  const pollenGroups = eu
    ? { grass: pollenStep(peak(['grass_pollen'])), tree: pollenStep(peak(['birch_pollen', 'alder_pollen', 'olive_pollen'])), weed: pollenStep(peak(['ragweed_pollen', 'mugwort_pollen'])) }
    : undefined;
  return { aqi, scale: eu ? 'eu' : 'us', pollen: worst, pollenGroups };
}

/** the usual high on the forecast days: the same dates over the last five years */
async function normalMaxFor(s: WxStopInput, a: string, b: string, today: string): Promise<number | undefined> {
  const newest = yearsBack((n) => lastYear(b, n) <= addDaysIso(today, -7));
  const runs = await Promise.all(
    [0, 1, 2, 3, 4].map((i) =>
      getJson(`https://archive-api.open-meteo.com/v1/archive?latitude=${s.lat}&longitude=${s.lng}&timezone=auto&start_date=${lastYear(a, newest + i)}&end_date=${lastYear(b, newest + i)}&daily=temperature_2m_max`)
    )
  );
  const all = runs.flatMap((j) => ((j?.daily?.temperature_2m_max as (number | null)[] | undefined) || []).filter((v): v is number => typeof v === 'number'));
  return all.length >= 5 ? all.reduce((x, y) => x + y, 0) / all.length : undefined;
}

/** rain over the next two hours, in 15-minute steps */
async function soonFor(s: WxStopInput): Promise<{ time: string; mm: number }[] | undefined> {
  const j = await getJson(`https://api.open-meteo.com/v1/forecast?latitude=${s.lat}&longitude=${s.lng}&timezone=auto&minutely_15=precipitation&forecast_minutely_15=12&past_minutely_15=1`);
  const t = (j?.minutely_15?.time as string[] | undefined) || [];
  const p = (j?.minutely_15?.precipitation as (number | null)[] | undefined) || [];
  if (!t.length) return undefined;
  return t.map((time, i) => ({ time, mm: num(p[i]) }));
}
const daysBetweenIso = (a: string, b: string) => Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / 864e5);

/** snow on the ground at the hotel (Open-Meteo): the forecast's depth when the stay is close, else last year's on the
 *  same dates (the ERA5 archive). Left out when there's none to speak of. */
async function snowFor(s: WxStopInput, from: string, last: string, forecastEnd: string, freshCm: number): Promise<SnowWx | undefined> {
  const depthOf = (j: any): number => {
    const v = ((j?.hourly?.snow_depth as (number | null)[] | undefined) || []).filter((x): x is number => typeof x === 'number');
    return v.length ? Math.max(...v) * 100 : 0;
  };
  if (from <= forecastEnd) {
    const to = last < forecastEnd ? last : forecastEnd;
    const j = await getJson(`https://api.open-meteo.com/v1/forecast?latitude=${s.lat}&longitude=${s.lng}&timezone=auto&start_date=${from}&end_date=${to}&hourly=snow_depth`);
    const depthCm = depthOf(j);
    if (depthCm < 1 && freshCm < 1) return undefined;
    return { depthCm, usual: false, freshCm: freshCm >= 1 ? freshCm : undefined };
  }
  const end = addDaysIso(from, 6) < last ? addDaysIso(from, 6) : last;
  const j = await getJson(`https://archive-api.open-meteo.com/v1/archive?latitude=${s.lat}&longitude=${s.lng}&timezone=auto&start_date=${lastYear(from)}&end_date=${lastYear(end)}&hourly=snow_depth`);
  const depthCm = depthOf(j);
  return depthCm >= 1 ? { depthCm, usual: true } : undefined;
}

export async function stopDetail(s: WxStopInput): Promise<StopDetail | null> {
  const key = `${s.lat.toFixed(2)},${s.lng.toFixed(2)},${s.checkIn},${s.checkOut}`;
  const hit = memo.get(key);
  if (hit && Date.now() - hit.at < 20 * 60 * 1000) return hit.v;
  const wx = await stopWeather(s.lat, s.lng, s.checkIn, s.checkOut).catch(() => null);
  if (!wx || !wx.days.length) return null;
  const today = todayIso();
  const from = wx.days[0].date;
  const last = wx.days[wx.days.length - 1].date;
  const forecastEnd = addDaysIso(today, 15);
  const days: DayDetail[] = wx.days.map((d) => ({ ...d }));
  const byDate = new Map(days.map((d) => [d.date, d]));
  let hours: HourWx[] = [];
  let now: NowWx | undefined;
  let offsetSec = Math.round(s.lng / 15) * 3600;
  const underway = s.checkIn <= today;
  try {
    if (from <= forecastEnd) {
      const to = last < forecastEnd ? last : forecastEnd;
      const url =
        `https://api.open-meteo.com/v1/forecast?latitude=${s.lat}&longitude=${s.lng}&timezone=auto&start_date=${from}&end_date=${to}` +
        `&daily=sunrise,sunset,daylight_duration,sunshine_duration,wind_speed_10m_max,wind_gusts_10m_max,wind_direction_10m_dominant,apparent_temperature_max,precipitation_sum,snowfall_sum` +
        `&hourly=temperature_2m,weather_code,precipitation_probability,is_day,uv_index,relative_humidity_2m,visibility,wind_speed_10m,wind_direction_10m,precipitation` +
        (underway ? `&current=temperature_2m,apparent_temperature,relative_humidity_2m,weather_code,is_day,wind_speed_10m,wind_direction_10m,wind_gusts_10m` : '');
      const res = await fetch(url, { headers: UA });
      if (res.ok) {
        const j = await res.json();
        offsetSec = num(j?.utc_offset_seconds, offsetSec);
        const d = j?.daily;
        (d?.time as string[] | undefined)?.forEach((date, i) => {
          const day = byDate.get(date);
          if (!day) return;
          day.sunrise = d.sunrise?.[i] ?? undefined;
          day.sunset = d.sunset?.[i] ?? undefined;
          day.daylight = num(d.daylight_duration?.[i], 0) || undefined;
          day.polar = polarOf(d.daylight_duration?.[i], day.sunrise, day.sunset);
          // the forecast's last days come back empty: no wind of 0 and no "feels like 0°" for them (2 Jan 2027)
          if (typeof d.apparent_temperature_max?.[i] !== 'number') return;
          day.wind = num(d.wind_speed_10m_max?.[i]);
          day.gusts = num(d.wind_gusts_10m_max?.[i]);
          day.windDir = num(d.wind_direction_10m_dominant?.[i]);
          day.feelsMax = num(d.apparent_temperature_max?.[i]);
          day.mm = num(d.precipitation_sum?.[i]);
          day.snowCm = num(d.snowfall_sum?.[i]);
          if (typeof d.sunshine_duration?.[i] === 'number') day.sunshine = d.sunshine_duration[i];
        });
        const h = j?.hourly;
        hours = ((h?.time as string[] | undefined) || []).map((time, i) => ({
          time,
          temp: num(h.temperature_2m?.[i]),
          code: num(h.weather_code?.[i]),
          rain: num(h.precipitation_probability?.[i]),
          isDay: num(h.is_day?.[i], 1) === 1,
          uv: num(h.uv_index?.[i]),
          humidity: num(h.relative_humidity_2m?.[i]),
          visibility: num(h.visibility?.[i]),
          wind: num(h.wind_speed_10m?.[i]),
          windDir: num(h.wind_direction_10m?.[i]),
          mm: num(h.precipitation?.[i]),
        })).filter((_, i) => typeof h.temperature_2m?.[i] === 'number');
        const c = j?.current;
        if (c && typeof c.temperature_2m === 'number') {
          now = {
            temp: c.temperature_2m,
            feels: num(c.apparent_temperature, c.temperature_2m),
            humidity: num(c.relative_humidity_2m),
            wind: num(c.wind_speed_10m),
            gusts: num(c.wind_gusts_10m),
            windDir: num(c.wind_direction_10m),
            code: num(c.weather_code),
            isDay: num(c.is_day, 1) === 1,
            time: String(c.time || ''),
          };
        }
      }
    }
    // days past the forecast: last year's sunrise and sunset on the same dates (they move by a minute at most)
    const missing = days.filter((d) => !d.sunrise);
    if (missing.length) {
      const a = missing[0].date;
      const b = missing[Math.min(missing.length, 14) - 1].date;
      const back = (iso: string) => `${Number(iso.slice(0, 4)) - 1}${iso.slice(4)}`.replace(/-02-29$/, '-02-28');
      const url =
        `https://archive-api.open-meteo.com/v1/archive?latitude=${s.lat}&longitude=${s.lng}&timezone=auto` +
        `&start_date=${back(a)}&end_date=${back(b)}&daily=sunrise,sunset,daylight_duration`;
      const res = await fetch(url, { headers: UA });
      if (res.ok) {
        const j = await res.json();
        offsetSec = num(j?.utc_offset_seconds, offsetSec);
        const d = j?.daily;
        (d?.time as string[] | undefined)?.forEach((date, i) => {
          const day = byDate.get(`${Number(date.slice(0, 4)) + 1}${date.slice(4)}`);
          if (!day || day.sunrise) return;
          const shift = (t?: string) => (t ? `${day.date}${t.slice(10)}` : undefined);
          day.sunrise = shift(d.sunrise?.[i]);
          day.sunset = shift(d.sunset?.[i]);
          day.daylight = num(d.daylight_duration?.[i], 0) || undefined;
          day.polar = polarOf(d.daylight_duration?.[i], day.sunrise, day.sunset);
        });
      }
    }
  } catch {
    // the averages alone still make a page
  }
  // the extras, side by side; any that fail just leave their tile out
  const fcTo = last < forecastEnd ? last : forecastEnd;
  const freshCm = days.reduce((n, d) => n + (d.snowCm ?? 0), 0);
  const [sea, air, soon, normalMax, snow] = await Promise.all([
    seaFor(s, from, last, today).catch(() => undefined),
    airFor(s, from, last, today).catch(() => undefined),
    underway ? soonFor(s).catch(() => undefined) : Promise.resolve(undefined),
    from <= forecastEnd && !wx.typical ? normalMaxFor(s, from, fcTo, today).catch(() => undefined) : Promise.resolve(undefined),
    snowFor(s, from, last, forecastEnd, freshCm).catch(() => undefined),
  ]);
  const v: StopDetail = { input: s, wx, days, hours, now, offsetSec, underway, sea, air, soon, normalMax, snow };
  memo.set(key, { at: Date.now(), v });
  return v;
}

/** the time at the place right now, as "YYYY-MM-DDTHH:MM" */
export function localNow(offsetSec: number): string {
  return new Date(Date.now() + offsetSec * 1000).toISOString().slice(0, 16);
}

/** "06:33" or "6:33 AM", as the phone shows times, from Open-Meteo's local "2026-12-15T06:33" */
export function clock(local?: string, hourOnly = false): string {
  if (!local) return '';
  const d = new Date(`${local.slice(0, 16)}:00Z`);
  if (Number.isNaN(d.getTime())) return '';
  try {
    return d.toLocaleTimeString(undefined, hourOnly ? { hour: '2-digit', timeZone: 'UTC' } : { hour: '2-digit', minute: '2-digit', timeZone: 'UTC' });
  } catch {
    return local.slice(11, hourOnly ? 13 : 16);
  }
}

/** miles and mph in Britain and America (and on a Fahrenheit phone), else km and km/h */
export function usesMiles(): boolean {
  const r = (deviceRegion() || '').toUpperCase();
  return usesFahrenheit() || r === 'GB' || r === 'US' || r === 'LR' || r === 'MM';
}
export function showSpeed(kmh: number): { n: string; unit: string } {
  return usesMiles() ? { n: String(Math.round(kmh / 1.609)), unit: 'mph' } : { n: String(Math.round(kmh)), unit: 'km/h' };
}
/** snow depth: inches on a Fahrenheit phone, else cm */
export function showSnow(cm: number): string {
  if (usesFahrenheit()) {
    const inch = cm / 2.54;
    return `${inch < 1 ? '<1' : Math.round(inch)} in`;
  }
  return `${cm < 1 ? '<1' : Math.round(cm)} cm`;
}
export function showDistance(m: number): string {
  if (usesMiles()) return `${Math.round(m / 1609)} mi`;
  return `${Math.round(m / 1000)} km`;
}
export function compassPoint(deg: number): string {
  const pts = ['N', 'NNE', 'NE', 'ENE', 'E', 'ESE', 'SE', 'SSE', 'S', 'SSW', 'SW', 'WSW', 'W', 'WNW', 'NW', 'NNW'];
  return pts[Math.round((((deg % 360) + 360) % 360) / 22.5) % 16];
}

/** the moon on a date: how far through its cycle (0 new, 0.5 full) and its name */
export function moonPhase(iso: string): { frac: number; lit: number; name: string } {
  const synodic = 29.530588853;
  const ref = Date.UTC(2000, 0, 6, 18, 14) / 864e5;
  const t = Date.parse(`${iso}T20:00:00Z`) / 864e5;
  const age = (((t - ref) % synodic) + synodic) % synodic;
  const frac = age / synodic;
  const lit = (1 - Math.cos(2 * Math.PI * frac)) / 2;
  const name =
    frac < 0.03 || frac > 0.97 ? 'New moon'
    : frac < 0.22 ? 'Waxing crescent'
    : frac < 0.28 ? 'First quarter'
    : frac < 0.47 ? 'Waxing gibbous'
    : frac < 0.53 ? 'Full moon'
    : frac < 0.72 ? 'Waning gibbous'
    : frac < 0.78 ? 'Last quarter'
    : 'Waning crescent';
  return { frac, lit, name };
}

/** minutes since midnight from a local "…T06:33" */
export function minutesOf(local?: string): number | null {
  if (!local || local.length < 16) return null;
  return Number(local.slice(11, 13)) * 60 + Number(local.slice(14, 16));
}

// ---------------------------------------------------------------- opening the page

let pending: { title: string; stops: WxStopInput[] } | null = null;
/** the trip's stops travel to the page in memory: they're too long for a link */
export function openTripWeather(title: string, stops: WxStopInput[]) {
  pending = { title, stops };
  router.push('/trip-weather' as never);
}
export function tripWeatherArgs(): { title: string; stops: WxStopInput[] } | null {
  return pending;
}
