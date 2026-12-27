import { useEffect, useState } from 'react';
import { BRAND } from './brand';
import { t } from './i18n';

/**
 * Fog, storms, snow or strong wind at the two airports of a flight, around take-off and landing (Oliver, 27 Dec 2026). From the
 * airports' own reports and forecasts, the ones pilots get, through our own server (uncharted-itinerary-live,
 * supabase/functions/airport-weather). Free, apart from the paid flight lookups. Our server is told two airports and two times,
 * never the flight number or who is asking. An airport with no forecast for that time is simply not in the answer.
 */
export type SkyKind = 'storms' | 'ice' | 'snow' | 'fog' | 'wind' | 'dust' | 'rain' | 'clear';
export type AirportSky = { code: string; at: 'leave' | 'land'; kind: SkyKind; how: 'now' | 'forecast' | 'possible' };

const URL_BASE = 'https://yfupehkygkkccybefuam.supabase.co/functions/v1/airport-weather';
const MIN = 60_000;
const HOUR = 60 * MIN;
const KEEP = 20 * MIN;
const kept = new Map<string, { at: number; v: AirportSky[] }>();
const asking = new Map<string, Promise<AirportSky[] | null>>();

export const SKY_NAMES: Record<Exclude<SkyKind, 'clear'>, string> = {
  storms: 'Thunderstorms', ice: 'Freezing rain', snow: 'Snow', fog: 'Fog', wind: 'Strong wind', dust: 'Sand or dust', rain: 'Heavy rain',
};

/** where, when and how sure, in one plain sentence */
export function skyLine(x: AirportSky): string {
  const v = { airport: x.code };
  if (x.how === 'now') return t('At {airport} now', v);
  if (x.how === 'forecast') return t(x.at === 'leave' ? 'Forecast at {airport} around take-off' : 'Forecast at {airport} around landing', v);
  return t(x.at === 'leave' ? 'Possible at {airport} around take-off' : 'Possible at {airport} around landing', v);
}
/** the quiet line for the airports with nothing in their forecast */
export function clearLine(skies: AirportSky[]): string | null {
  const ok = skies.filter((x) => x.kind === 'clear');
  if (ok.length >= 2) return t('No fog, storms, snow or strong wind forecast at {from} or {to}', { from: ok[0].code, to: ok[1].code });
  if (!ok.length) return null;
  return t(ok[0].at === 'leave' ? 'No fog, storms, snow or strong wind forecast at {airport} around take-off' : 'No fog, storms, snow or strong wind forecast at {airport} around landing', { airport: ok[0].code });
}

const KINDS = new Set<string>([...Object.keys(SKY_NAMES), 'clear']);
async function ask(key: string, url: string): Promise<AirportSky[] | null> {
  const going = asking.get(key);
  if (going) return going;
  const p = (async () => {
    try {
      const r = await fetch(url, { headers: { apikey: BRAND.supabasePublishableKey, Authorization: `Bearer ${BRAND.supabasePublishableKey}` } });
      const j = r.ok ? await r.json() : null;
      if (!Array.isArray(j?.skies)) return null;
      const v = (j.skies as AirportSky[]).filter((x) => x && KINDS.has(x.kind) && !!x.code);
      if (kept.size > 40) kept.clear();
      kept.set(key, { at: Date.now(), v });
      return v;
    } catch {
      return null;
    } finally {
      asking.delete(key);
    }
  })();
  asking.set(key, p);
  return p;
}

/** dep and arr are the newest times known (ms). `off`: it has left, so only the landing still matters. `on`: false asks nothing */
export function useAirportWeather(from: string | undefined, to: string | undefined, dep: number, arr: number, off: boolean, on: boolean, now: number): AirportSky[] {
  const wanted = on && !!from && !!to && dep - now < 24 * HOUR && arr - now > -15 * MIN;
  // times to the nearest ten minutes, so a delay of a minute or two is not a new question
  const near = (ms: number) => new Date(Math.round(ms / (10 * MIN)) * 10 * MIN).toISOString();
  const q = wanted ? `from=${from}&to=${to}${off ? '' : `&departUtc=${encodeURIComponent(near(dep))}`}&arriveUtc=${encodeURIComponent(near(arr))}` : '';
  const [got, setGot] = useState<{ q: string; v: AirportSky[] } | null>(null);
  const turn = Math.floor(now / (5 * MIN));
  useEffect(() => {
    if (!q) return;
    let live = true;
    const had = kept.get(q);
    if (had) setGot({ q, v: had.v });
    if (!had || Date.now() - had.at >= KEEP) {
      void ask(q, `${URL_BASE}?${q}`).then((v) => {
        if (!live) return;
        if (v) setGot({ q, v });
        // no signal: "now" must not stand for hours, so an answer is let go after an hour
        else if (had && Date.now() - had.at > HOUR) setGot(null);
      });
    }
    return () => { live = false; };
  }, [q, turn]);
  if (!q || !got) return [];
  // a new time is being asked about: the last answer stands until it comes, without the end that has passed
  return got.v.filter((x) => (x.at === 'leave' ? x.code === from && !off : x.code === to));
}
