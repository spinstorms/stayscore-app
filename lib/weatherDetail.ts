import { router } from 'expo-router';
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
export type WxStopInput = { key: string; name: string; lat: number; lng: number; checkIn: string; checkOut: string; /** the hotel you stay at there */ hotel?: string; hotelId?: string; brand?: string };

export type HourWx = { time: string; temp: number; code: number; rain: number; isDay: boolean; uv: number; humidity: number; visibility: number };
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
};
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
};

const UA = { 'User-Agent': 'StayOdds/1.4 (travel app)', Accept: 'application/json' };
const num = (v: unknown, d = 0) => (typeof v === 'number' && Number.isFinite(v) ? v : d);
const memo = new Map<string, { at: number; v: StopDetail | null }>();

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
        `&daily=sunrise,sunset,daylight_duration,wind_speed_10m_max,wind_gusts_10m_max,wind_direction_10m_dominant,apparent_temperature_max,precipitation_sum` +
        `&hourly=temperature_2m,weather_code,precipitation_probability,is_day,uv_index,relative_humidity_2m,visibility` +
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
          day.wind = num(d.wind_speed_10m_max?.[i]);
          day.gusts = num(d.wind_gusts_10m_max?.[i]);
          day.windDir = num(d.wind_direction_10m_dominant?.[i]);
          day.feelsMax = num(d.apparent_temperature_max?.[i]);
          day.mm = num(d.precipitation_sum?.[i]);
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
        }));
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
        });
      }
    }
  } catch {
    // the averages alone still make a page
  }
  const v: StopDetail = { input: s, wx, days, hours, now, offsetSec, underway };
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
