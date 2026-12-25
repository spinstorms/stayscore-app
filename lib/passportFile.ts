/**
 * Your Passport as a file, to carry it from one phone to another (Oliver 26 Dec: iPhone to Pixel, "sync it with Google
 * Drive and let them download it"). You save it wherever you like; it never touches our server and needs no sign-in.
 * A plain .csv: iPhones open it with StayOdds, any spreadsheet can read it, and each row's last column holds the whole
 * record. Booking codes, notes and costs are left out. Pure, tested in lib/__tests__/passportFile.test.ts.
 */
// @ts-ignore node's test runner needs the .ts extension
import { parseCsv, type FileFlight } from './flightFile.ts';

export type FlightRow = FileFlight & { source?: string };
export interface VisitRow { id: string; country: string; from: string; to: string; lat: number; lng: number; photos: number; hotelIds: string[]; stayed: string[] }
export interface PassportFile { flights: FlightRow[]; visits: VisitRow[]; unread: number }

const MARK = 'StayOdds Passport';
const HEAD = [MARK, 'Date', 'Until', 'Flight', 'From', 'To', 'Country', 'Data'];
const TEXTS = ['carrier', 'departTime', 'arriveTime', 'seat', 'aircraft', 'terminal', 'gate', 'source'] as const;
const DAY = /^\d{4}-\d{2}-\d{2}$/;
const CODE = /^[A-Z]{3}$/;

const cell = (v: unknown) => {
  const s = String(v ?? '');
  return /[",\n\r;]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};

/** only what a flight in the Passport needs, whatever else the record holds */
function flightOf(f: any): FlightRow | null {
  const fromCode = String(f?.fromCode ?? '').toUpperCase();
  const toCode = String(f?.toCode ?? '').toUpperCase();
  if (!DAY.test(f?.date) || !CODE.test(fromCode) || !CODE.test(toCode)) return null;
  const out: any = { date: f.date, fromCode, toCode };
  for (const k of TEXTS) if (typeof f[k] === 'string' && f[k] && f[k].length <= 60) out[k] = f[k];
  if (Number.isFinite(f.lateMin)) out.lateMin = f.lateMin;
  return out;
}
function visitOf(v: any): VisitRow | null {
  if (!v || !/^[A-Z]{2}$/.test(v.country) || !DAY.test(v.from) || !DAY.test(v.to) || v.to < v.from) return null;
  if (!Number.isFinite(v.lat) || !Number.isFinite(v.lng) || Math.abs(v.lat) > 90 || Math.abs(v.lng) > 180) return null;
  const ids = (a: any): string[] => (Array.isArray(a) ? a.filter((x) => typeof x === 'string' && x.length <= 120).slice(0, 50) : []);
  return { id: `${v.country}|${v.from}`, country: v.country, from: v.from, to: v.to, lat: v.lat, lng: v.lng, photos: Number.isFinite(v.photos) ? v.photos : 0, hotelIds: ids(v.hotelIds), stayed: ids(v.stayed) };
}

export function writePassportFile(flights: any[], visits: any[]): string {
  const rows: unknown[][] = [HEAD];
  for (const x of flights) {
    const f = flightOf(x);
    if (f) rows.push(['Flight', f.date, '', f.carrier ?? '', f.fromCode, f.toCode, '', JSON.stringify(f)]);
  }
  for (const x of visits) {
    const v = visitOf(x);
    if (v) rows.push(['Trip', v.from, v.to, '', '', '', v.country, JSON.stringify(v)]);
  }
  return `${rows.map((r) => r.map(cell).join(',')).join('\r\n')}\r\n`;
}

/** null when it is some other file (a Flighty one, say) */
export function readPassportFile(text: string): PassportFile | null {
  if (!text.replace(/^\uFEFF/, '').trimStart().replace(/^"/, '').startsWith(MARK)) return null;
  const [head, ...rows] = parseCsv(text.replace(/^\uFEFF/, '').trimStart());
  const at = head.findIndex((h) => h.trim() === 'Data');
  const out: PassportFile = { flights: [], visits: [], unread: 0 };
  for (const r of rows) {
    if (r.length < 2 && !r[0]?.trim()) continue;
    let d: any = null;
    try {
      d = JSON.parse(r[at] ?? '');
    } catch {}
    const f = r[0] === 'Flight' ? flightOf(d) : null;
    const v = r[0] === 'Trip' ? visitOf(d) : null;
    if (f) out.flights.push(f);
    else if (v) out.visits.push(v);
    else out.unread++;
  }
  return out;
}
