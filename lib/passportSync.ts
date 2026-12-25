/**
 * The Passport on all your devices (Oliver 25 Dec: "it'd be good if there was a way to sync it across devices... rather
 * than having to just re-upload the sync file"). The flights you brought in and the stays from your photo trips travel in
 * a document of their own beside your trips (lib/sync.ts). Only the rules are here, pure, so they can be tested
 * (lib/__tests__/passportSync.test.ts).
 */
export interface PassportItem { id: string }
export interface PassportDoc { v: 1; flights: PassportItem[]; places: PassportItem[]; off?: true }
/** what each item looked like when the two sides last agreed: id → fingerprint */
export type Base = Record<string, string>;

/** the same text whatever order the server keeps the fields in */
export function steady(v: unknown): string {
  if (Array.isArray(v)) return `[${v.map(steady).join(',')}]`;
  if (v && typeof v === 'object') return `{${Object.entries(v).filter(([, x]) => x !== undefined).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)).map(([k, x]) => `${JSON.stringify(k)}:${steady(x)}`).join(',')}}`;
  return JSON.stringify(v) ?? 'null';
}
export function print(v: unknown): string {
  const s = steady(v);
  let h = 5381;
  for (let i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) | 0;
  return `${s.length.toString(36)}.${(h >>> 0).toString(36)}`;
}
export const baseOf = (list: PassportItem[]): Base => Object.fromEntries(list.map((x) => [x.id, print(x)]));

/**
 * One list from two devices. In both: the side that changed since they last agreed wins, this device when both did. In
 * one only: new there, so keep it, or deleted on the other side, so it goes.
 */
export function mergeList<T extends PassportItem>(local: T[], remote: T[], base: Base): T[] {
  const there = new Map(remote.map((x) => [x.id, x]));
  const here = new Set(local.map((x) => x.id));
  const out: T[] = [];
  for (const l of local) {
    const r = there.get(l.id);
    if (r) out.push(print(l) === base[l.id] ? r : l);
    else if (!(l.id in base)) out.push(l);
  }
  for (const r of remote) if (!here.has(r.id) && !(r.id in base)) out.push(r);
  return out;
}

const items = (v: unknown): PassportItem[] => (Array.isArray(v) ? v.filter((x) => x && typeof x === 'object' && typeof x.id === 'string') : []);
/** the server's copy, or null when there is none to read */
export function readPassportDoc(v: unknown): PassportDoc | null {
  if (!v || typeof v !== 'object') return null;
  const d = v as PassportDoc;
  if (d.off === true) return { v: 1, flights: [], places: [], off: true };
  return Array.isArray(d.flights) && Array.isArray(d.places) ? { v: 1, flights: items(d.flights), places: items(d.places) } : null;
}
export const sameList = (a: PassportItem[], b: PassportItem[]): boolean => print([...a].sort((x, y) => (x.id < y.id ? -1 : 1))) === print([...b].sort((x, y) => (x.id < y.id ? -1 : 1)));
