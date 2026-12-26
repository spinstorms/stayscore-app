/**
 * The link that goes with a shared flight: stayodds.com/flight/?f=BA117&a=LHR&b=JFK&t=…&u=…&h=…
 * The page needs nothing stored anywhere: t and u are the timetable's leaving and landing moments (minutes since 1970,
 * base 36). The page (uncharted-itinerary-live/assets/flight/page.js), the App Clip and this app all read it.
 */
export interface FlightLink {
  flight: string;
  from: string;
  to: string;
  /** timetable, ms */
  dep: number;
  arr: number;
  hotel?: string;
  /** this link's own code, for a landing time sent later (lib/flightShareBack.ts) */
  code?: string;
  /** a landing time you read off the plane's screen, ms, and when: the link carries it, as messaging Wi-Fi sends nothing else */
  land?: number;
  landAt?: number;
}
export const FLIGHT_PAGE = 'https://stayodds.com/flight/';
const MIN = 60000;

const clockMin = (v?: string | null) => {
  const m = /^(\d{1,2}):(\d{2})/.exec((v || '').trim());
  return m ? +m[1] * 60 + +m[2] : null;
};
/** the timetable moment behind a time the live data has moved ("21:58, was 21:33") */
export function beforeDelay(ms: number, now?: string | null, was?: string | null): number {
  const a = clockMin(now), b = clockMin(was);
  if (a == null || b == null) return ms;
  let d = a - b;
  if (d > 720) d -= 1440;
  if (d < -720) d += 1440;
  return ms - d * MIN;
}

const clean = (v?: string | null) => (v || '').toUpperCase().replace(/\s+/g, '');

export function flightLink(x: Partial<FlightLink>): string | null {
  const f = clean(x.flight).replace(/^([A-Z0-9]{2})0+(?=\d)/, '$1'), a = clean(x.from), b = clean(x.to);
  if (!/^[A-Z0-9]{2}\d{1,4}[A-Z]?$/.test(f) || !/^[A-Z]{3}$/.test(a) || !/^[A-Z]{3}$/.test(b)) return null;
  if (!x.dep || !x.arr || !(x.arr > x.dep) || x.arr - x.dep > 30 * 60 * MIN) return null;
  const t = (ms: number) => Math.round(ms / MIN).toString(36);
  return `${FLIGHT_PAGE}?f=${f}&a=${a}&b=${b}&t=${t(x.dep)}&u=${t(x.arr)}${x.hotel && /^[a-z0-9-]{3,90}$/.test(x.hotel) ? `&h=${x.hotel}` : ''}${/^[a-z0-9]{12}$/.test(x.code || '') ? `&k=${x.code}` : ''}${x.land && x.landAt ? `&l=${t(x.land)}&m=${t(x.landAt)}` : ''}`;
}

/** reads the link, or null when a part is missing or wrong (anyone can type one) */
export function readFlightLink(p: { f?: string; a?: string; b?: string; t?: string; u?: string }): FlightLink | null {
  const at = (v?: string) => (/^[a-z0-9]{5,6}$/.test(v || '') ? parseInt(v!, 36) * MIN : 0);
  const x = { flight: clean(p.f), from: clean(p.a), to: clean(p.b), dep: at(p.t), arr: at(p.u) };
  return flightLink(x) ? x : null;
}
