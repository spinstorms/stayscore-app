/**
 * An airport's own flights, leaving and landing (Oliver, 31 Dec 2026: "build all the boards"). Free: our small service
 * (server/boards) keeps each airport's list for a few minutes, so an airport is asked once for everybody. We are told only which
 * airport is looked at. An airport taken off the service disappears here by itself.
 */
export type BoardRow = {
  /** "BA771" */ f: string; /** the other airport */ to?: string; /** due, on the airport's own clock */ s: string; /** a new time */ e?: string;
  /** left, or landed */ d?: string; /** gate */ g?: string; /** terminal */ t?: string; /** belt */ b?: string; /** cancelled */ x?: 1; /** partners' numbers */ n?: string[];
};
export type Board = { code: string; by: string; url: string; zone: string; at: number; D: BoardRow[]; A: BoardRow[]; left?: [number, number]; /** left late, and off the list by now */ late?: BoardRow[] };

const BASE = 'https://boards.stayodds.com';
/** the airports we start with; the service's own list replaces it as soon as it is read */
export const BOARD_AIRPORTS: Record<string, string> = {
  Norway: 'OSL BGO TRD SVG TOS AES ALF ANX BDU BJF BNN BOO BVG EVE FDE FRO HAA HAU HFT HMR HOV HVG KKN KRS KSU LKL LKN LYR MEH MJF MOL MQN OSY RET RRS RVK SDN SKN SOG SSJ SVJ TRF VAW VDB VDS VRY',
  Finland: 'HEL IVL JOE JYV KAJ KAO KEM KOK KTT KUO MHQ OUL POR RVN TKU TMP VAA',
  Sweden: 'ARN GOT BMA MMX LLA UME OSD VBY RNB KRN',
  Taiwan: 'TPE TSA KHH RMQ TNN HUN TTT CYI PIF HCN MZG KNH LZN MFK GNI KYD CMJ WOT',
  Netherlands: 'AMS', France: 'LYS', Germany: 'HAM', Switzerland: 'GVA', Israel: 'TLV',
};
let list = BOARD_AIRPORTS, asked = 0;
const codesOf = (l: Record<string, string>) => new Set(Object.values(l).join(' ').split(' '));
let codes = codesOf(list);
export const boardAirports = (): Record<string, string> => list;
export const hasBoard = (code?: string | null): boolean => !!code && codes.has(code.toUpperCase());

const isRow = (r: unknown): r is BoardRow => { const x = r as BoardRow; return !!x && typeof x.f === 'string' && /^\d{4}-\d\d-\d\dT\d\d:\d\d$/.test(x.s); };
export function readBoard(j: unknown): Board | null {
  const b = j as Board;
  if (!b || typeof b.code !== 'string' || typeof b.by !== 'string' || !/^https:\/\//.test(b.url ?? '') || !Array.isArray(b.D) || !Array.isArray(b.A)) return null;
  return { ...b, D: b.D.filter(isRow), A: b.A.filter(isRow), left: Array.isArray(b.left) && b.left[0] >= 10 ? b.left : undefined, late: Array.isArray(b.late) ? b.late.filter(isRow) : undefined };
}
const DIRECT = 'https://yfupehkygkkccybefuam.supabase.co/functions/v1/airport-board?airport=';
/** the answer, 'busy' when our service answers without a board, 'lost' when the phone can't reach it */
async function look(url: string, ms: number): Promise<unknown> {
  const stop = new AbortController(), timer = setTimeout(() => stop.abort(), ms);
  try {
    const r = await fetch(url, { signal: stop.signal });
    return r.ok ? await r.json() : 'busy';
  } catch { return 'lost'; } finally { clearTimeout(timer); }
}
/** one bad moment is not the end of it (Oliver, 31 Dec 2026: every board said "not answering"): a second try, and when our service
 *  can't be reached at all, straight to where it gets its boards */
async function get(path: string): Promise<unknown> {
  const first = await look(`${BASE}${path}`, 25_000);
  if (typeof first !== 'string') return first;
  await new Promise((done) => setTimeout(done, 2_000));
  const code = path.slice(1);
  const second = await look(first === 'lost' && code ? `${DIRECT}${code}` : `${BASE}${path}`, 20_000);
  return typeof second === 'string' ? null : second;
}
const kept = new Map<string, Board>();
export const boardKept = (code: string): Board | null => { const b = kept.get(code); return b && Date.now() - b.at < 45 * 60_000 ? b : null; };
export async function askBoard(code: string): Promise<Board | null> {
  const b = readBoard(await get(`/${code}`));
  if (b) kept.set(code, b);
  return b;
}
/** once a day at most, when the airports page opens */
export async function askBoardAirports(): Promise<void> {
  if (Date.now() - asked < 24 * 3_600_000) return;
  asked = Date.now();
  const l = ((await get('/')) as { airports?: Record<string, string> } | null)?.airports;
  if (l && typeof l === 'object' && Object.values(l).length && Object.values(l).every((v) => typeof v === 'string' && /^[A-Z ]+$/.test(v))) { list = l; codes = codesOf(l); }
}

/** minutes later than the timetable (minus: early), by the newest time there is */
export const lateBy = (r: BoardRow): number => { const now = r.d ?? r.e; return now ? Math.round((Date.parse(`${now}Z`) - Date.parse(`${r.s}Z`)) / 60_000) : 0; };
export const hm = (v: string) => v.slice(11, 16);
/** "BA 771" */
export const flightNo = (f: string) => { const m = /^([A-Z]{3}|[A-Z0-9]{2})(\d.*)$/.exec(f); return m ? `${m[1]} ${m[2]}` : f; };
/** this day on the airport's own clock, "2026-12-31" */
export const dayThere = (zone: string, at = Date.now()): string => {
  try { return new Intl.DateTimeFormat('en-CA', { timeZone: zone, year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(at)); } catch { return new Date(at).toISOString().slice(0, 10); }
};
/** typed: a town, an airport's code or a flight number, a partner's number too */
export function matches(r: BoardRow, typed: string, town: string): boolean {
  const flat = (v: string) => v.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/ø/gi, 'o').replace(/æ/gi, 'ae').toLowerCase().replace(/\s+/g, '');
  const q = flat(typed);
  return !q || [town, r.to ?? '', r.f, ...(r.n ?? [])].some((v) => flat(v).includes(q));
}
