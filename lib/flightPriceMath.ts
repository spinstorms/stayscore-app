/** What is in stayodds.com/data/flight-prices/<home city>.json and how it is read: no screen and no network here, so it can be tested. */
export type Fare = [gbp: number, airline: string, stops: number, leaves: string, back: string];
export interface FareFile { v: 1; at: string; p: Record<string, { u: string; m: Record<string, Fare>; n?: [gbp: number, airline: string, leaves: string, back: string] }> }
export interface Fares { from: string; to: string; /** the next twelve months, this one first; null where nobody has found a price lately */ months: { m: number; key: string; fare: Fare | null }[]; low: number; nonstop: Fare | null }

/** airports that share a city's prices */
const CITY: Record<string, string> = {
  LHR: 'LON', LGW: 'LON', STN: 'LON', LTN: 'LON', LCY: 'LON', SEN: 'LON', EWR: 'NYC', JFK: 'NYC', LGA: 'NYC', CDG: 'PAR', ORY: 'PAR', BVA: 'PAR', HND: 'TYO', NRT: 'TYO', MXP: 'MIL', LIN: 'MIL', BGY: 'MIL',
  FCO: 'ROM', CIA: 'ROM', IAD: 'WAS', DCA: 'WAS', ORD: 'CHI', MDW: 'CHI', ICN: 'SEL', GMP: 'SEL', ITM: 'OSA', KIX: 'OSA', UKB: 'OSA', DMK: 'BKK', PVG: 'SHA', PEK: 'BJS', PKX: 'BJS', CGK: 'JKT', HLP: 'JKT',
  GRU: 'SAO', CGH: 'SAO', VCP: 'SAO', GIG: 'RIO', SDU: 'RIO', EZE: 'BUE', AEP: 'BUE', ARN: 'STO', BMA: 'STO', NYO: 'STO', YYZ: 'YTO', YTZ: 'YTO', YUL: 'YMQ', DWC: 'DXB', SAW: 'IST', KEF: 'REK', TFN: 'TCI', TFS: 'TCI',
  IAH: 'HOU', CTS: 'SPK', TSA: 'TPE', BSL: 'EAP', MLH: 'EAP', DAL: 'DFW', CRL: 'BRU', TRF: 'OSL', HHN: 'FRA',
};
export const cityOf = (code: string): string => CITY[code] ?? code;
/** the home cities a file is made for every day (data/flight-price-places.json on the website) */
const HOMES = new Set('LON MAN EDI BHX BRS GLA DUB PAR AMS BRU FRA MUC BER HAM DUS ZRH GVA VIE MIL ROM MAD BCN LIS STO OSL CPH HEL WAW ATH IST DXB DOH SIN HKG BKK KUL TYO SEL TPE DEL BOM SYD MEL AKL NYC LAX SFO CHI MIA BOS YTO SAO JNB'.split(' '));
export const hasFares = (code: string): boolean => HOMES.has(cityOf(code));

const DAY = 86400000;
/** prices older than this are not shown: they will have changed */
const OLD = 4 * DAY;
export function isFareFile(j: unknown): j is FareFile {
  const f = j as FareFile | null;
  return Boolean(f && f.v === 1 && /^\d{4}-\d\d-\d\d$/.test(f.at) && f.p && typeof f.p === 'object');
}

export function faresIn(file: FareFile | null, from: string, to: string, now = new Date()): Fares | null {
  const a = cityOf(from), b = cityOf(to), r = a === b ? null : file?.p[b];
  if (!r || now.getTime() - Date.parse(`${r.u}T00:00:00Z`) > OLD) return null;
  const today = now.toISOString().slice(0, 10);
  const ok = (x?: Fare): Fare | null => (x && x[0] > 0 && x[3] >= today ? x : null);
  const months = Array.from({ length: 12 }, (_, i) => {
    const d = new Date(now.getFullYear(), now.getMonth() + i, 1), key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
    return { m: d.getMonth(), key, fare: ok(r.m[key]) };
  });
  const n = r.n && ok([r.n[0], r.n[1], 0, r.n[2], r.n[3]]);
  // a fare without stopping can be the lowest of its month too: the month never says more than it
  if (n) { const x = months.find((m) => m.key === n[3].slice(0, 7)); if (x && (!x.fare || x.fare[0] > n[0])) x.fare = n; }
  const all = months.map((x) => x.fare?.[0] ?? Infinity), low = all.indexOf(Math.min(...all));
  return Number.isFinite(all[low]) ? { from: a, to: b, months, low, nonstop: n || null } : null;
}

/** the same search on Aviasales, where the price was found, with our number in it */
export function fareLink(f: Fares, x: Fare, marker: string): string {
  const d = (s: string) => s.slice(8, 10) + s.slice(5, 7);
  return `https://www.aviasales.com/search/${f.from}${d(x[3])}${f.to}${x[4] ? d(x[4]) : ''}1?marker=${marker}`;
}
