// @ts-ignore node --test reads the .ts file directly
import { kmBetween, type PlaneSeen } from './planeMath.ts';
import type { Board } from './airportBoard';

/**
 * Will this flight leave late? (Oliver, 31 Dec 2026: "use that idea to estimate if flights are late".) Two free signs, both about the
 * very plane you will fly on:
 *   1. where it is now. Too far away to land, be emptied, cleaned and boarded in time: it can't leave on time.
 *   2. a flight that stops on the way (Taipei, Bangkok, London): it left its first airport late.
 * Checked on 114 real flights with a stop in Norway, 30 and 31 Dec 2026: 8 left the first airport 20 minutes late or more, and all
 * 8 left the next one at least 10 late; of the 88 that left on time, 1 was 15 late at the next.
 * It is always "may", never put into the flight's own times, and nothing is said when it isn't clear.
 */
const MIN = 60_000;
type P = { lat: number; lng: number };
/** two aisles take about an hour to empty, clean and board; one aisle half that. Kept short, so a warning means something */
export const turnMin = (type?: string | null): number => (/^(A?3(3|4|5|8)\d|A35K|B?7(4|6|7|8)[0-9A-Z])$/i.test((type ?? '').trim()) ? 60 : /^(A?(2|3)[12][0-9A-Z]|B?73[0-9A-Z]|B3[89]M|E\d\w+|BCS\d|AT\d+|DH\w+)$/i.test((type ?? '').trim()) ? 30 : 40);
/** gate to gate, a little quick rather than slow */
const flyMin = (km: number) => (km / 860) * 60 + 25;
/** under this it is not worth saying; over four hours it is far likelier that another plane will be used */
const LEAST = 15, MOST = 240;
const bearing = (a: P, b: P) => {
  const R = Math.PI / 180, y = Math.sin((b.lng - a.lng) * R) * Math.cos(b.lat * R), x = Math.cos(a.lat * R) * Math.sin(b.lat * R) - Math.sin(a.lat * R) * Math.cos(b.lat * R) * Math.cos((b.lng - a.lng) * R);
  return (Math.atan2(y, x) / R + 360) % 360;
};

/** minutes after `dep` (the time you are being told now) that this plane could be ready, or null */
export function planeTooFar(p: PlaneSeen, from: P, dep: number, now: number, type?: string | null): number | null {
  if (now - p.at > 12 * MIN || dep < now - 30 * MIN) return null;
  const km = kmBetween(p, from);
  if (p.ground) {
    if (km < 12) return null; // it is here
  } else if (km > 150) {
    // flying somewhere else first: when it comes back can't be known
    if (p.track == null || Math.abs(((p.track - bearing(p, from) + 540) % 360) - 180) > 50) return null;
  }
  const lands = p.at + (p.ground ? flyMin(km) + 10 : (km / 860) * 60 + 12) * MIN;
  const late = Math.round((lands + turnMin(type) * MIN - dep) / MIN);
  return late >= LEAST && late <= MOST ? late : null;
}

/** where an airline's flights start that stop on the way, of the airports whose list is free */
const STARTS: Record<string, string[]> = { BR: ['TPE'], CI: ['TPE'], IT: ['TPE'], JX: ['TPE'], KL: ['AMS'], AY: ['HEL'], SK: ['OSL', 'ARN'], DY: ['OSL'], D8: ['OSL'], LY: ['TLV'] };
export const startsAt = (flight: string, from: string): string[] => (STARTS[flight.slice(0, 2).toUpperCase()] ?? []).filter((c) => c !== from.toUpperCase());

/** an airport's own clock as a moment */
export function wallMs(local: string, zone: string): number {
  const as = Date.parse(`${local}Z`), f = new Intl.DateTimeFormat('en-GB', { timeZone: zone, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
  const there = (ms: number) => { const v = Object.fromEntries(f.formatToParts(new Date(ms)).map((x) => [x.type, x.value])); return Date.parse(`${v.year}-${v.month}-${v.day}T${v.hour}:${v.minute}Z`); };
  const once = as - (there(as) - as);
  return once - (there(once) - as);
}

export type EarlierLeg = { /** the airport it left */ code: string; /** how late it left there */ by: number; /** how late it may leave you, after the time you are being told now */ late: number };
/** the same flight number, late out of the airport before yours */
export function lateBefore(b: Board, x: { flight: string; from: string; to?: string | null; /** by the timetable */ due: number; /** the time you are being told now */ dep: number; /** between the two airports */ km: number; type?: string | null }): EarlierLeg | null {
  const f = x.flight.replace(/\s/g, '').toUpperCase(), from = x.from.toUpperCase();
  if (b.code === from) return null;
  for (const r of [...(b.late ?? []), ...b.D]) {
    const time = r.d ?? r.e;
    if (r.x || !time || r.f !== f || !r.to || (r.to !== from && r.to !== x.to?.toUpperCase())) continue;
    const left = wallMs(r.s, b.zone), stop = (x.due - left) / MIN - (x.km / 830) * 60 - 35;
    // the leg just before yours, not yesterday's: it has to fit between the two times
    if (stop < 10 || stop > 6 * 60) continue;
    // Taiwan's and Tel Aviv's times are the take-off, a quarter of an hour after leaving the stand
    const by = Math.round((Date.parse(`${time}Z`) - Date.parse(`${r.s}Z`)) / MIN) - (/Taipei|Jerusalem/.test(b.zone) && r.d ? 15 : 0);
    if (by < 20) return null;
    const late = Math.round(by - Math.max(0, stop - turnMin(x.type)) - (x.dep - x.due) / MIN);
    return late >= LEAST && late <= 12 * 60 ? { code: b.code, by, late } : null;
  }
  return null;
}
/** "about 40 min": it is worked out, so never to the minute */
export const roughly = (min: number): number => (min < 30 ? Math.round(min / 5) * 5 : Math.round(min / 10) * 10);
