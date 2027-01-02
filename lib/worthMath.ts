/**
 * What a night really costs you, hotel against hotel (Oliver, 2 Jan 2027: "calculate if the differences in cost are worth it"). The room, breakfast for
 * two, and what your status gives. Only what a programme promises is counted; "if available" is listed and never priced. No screen and no network here.
 */
import table from './status-benefits.json';

/** b bonus %, f breakfast, one = for one person, l late checkout [time, promised], u upgrade (2 = suites too), g lounge, p points instead of breakfast, n credit a night, s credit a stay */
export interface Benefit { b?: number; f?: 'none' | 'choice' | 'always' | 'credit' | 'weekend' | 'guests'; one?: 1; l?: 0 | [string | null, 0 | 1]; u?: 0 | 1 | 2; g?: 0 | 1; p?: number; n?: [number, string]; s?: [number, string]; maybe?: 1 }
interface Rule { m: string; t?: string[]; r?: string; o?: 0 | 1; c: Benefit }
interface Row { t: Record<string, Benefit>; w?: number; e?: [number, string]; x?: [string[], number][]; by?: Rule[] }
const T = table as unknown as Record<string, Row>;

export interface Stay { name: string; brand?: string | null; country: string; region?: string | null }
const plain = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/^the /, '').replace(/ (hotels?|resorts?|& resorts)$/g, '').trim();
const isResort = (h: Stay) => /\b(resort|beach|island|lagoon|villas?|retreat)\b/i.test(h.name) || h.country === 'Maldives';
const US = /^(united states|usa)$/i;
function inRegion(r: string | undefined, h: Stay): boolean {
  if (!r) return true;
  const us = US.test(h.country), west = us || h.country === 'Canada' || h.region === 'Europe';
  if (r === 'us') return us;
  if (r === '!us') return !us;
  if (r === 'w') return west;
  if (r === '!w') return !west;
  return (h.region === 'Asia' || h.region === 'Australia & Pacific') && !/^(georgia|kazakhstan)$/i.test(h.country);
}

/** what this status gives at this hotel; null when we have no sourced answer */
export function benefitOf(programme: string, tier: string | undefined, h: Stay): Benefit | null {
  const row = T[programme], base = tier ? row?.t[tier] : undefined;
  if (!row || !base || !tier) return null;
  // the hotel's own words decide: "Hilton Garden Inn" is not Hilton. The longest brand name that is in them is the one
  const hay = ` ${plain(`${h.brand ?? ''} ${h.name}`).replace(/[^a-z0-9&]+/g, ' ')} `;
  const has = (m: string) => hay.includes(` ${plain(m).replace(/[^a-z0-9&]+/g, ' ').trim()} `);
  const named = (row.by ?? []).filter((r) => r.m !== '*' && has(r.m)), best = Math.max(0, ...named.map((r) => plain(r.m).length));
  const out: Benefit = { ...base };
  for (const r of row.by ?? []) {
    if (r.m !== '*' && !(named.includes(r) && plain(r.m).length === best)) continue;
    if ((r.t && !r.t.includes(tier)) || !inRegion(r.r, h) || (r.o !== undefined && Boolean(r.o) !== isResort(h))) continue;
    Object.assign(out, r.c);
  }
  return out;
}

/** points a night earns and what they are worth in pounds; null when the programme's rate or worth has no source */
export function pointsOf(programme: string, b: Benefit, h: Stay, night: number, to: (gbp: number, currency: string) => number | null): { points: number; gbp: number } | null {
  const row = T[programme];
  if (!row?.w || !row.e) return null;
  const hay = plain(`${h.brand ?? ''} ${h.name}`), less = row.x?.find(([names]) => names.some((n) => hay.includes(n)));
  const spent = to(night, row.e[1]);
  if (spent == null) return null;
  const points = spent * (less ? less[1] : row.e[0]) * (1 + (b.b ?? 0) / 100);
  return { points, gbp: (points / 1000) * row.w };
}

/** breakfast out for two, in pounds: our guess, and the page says so and lets you change it */
export function breakfastOut(country: string): number {
  if (/^(thailand|vietnam|indonesia|sri lanka|cambodia|india|philippines|malaysia|laos|nepal|egypt|morocco|turkey|türkiye|china|bhutan|myanmar|tunisia|georgia)$/i.test(country)) return 12;
  if (/^(switzerland|norway|iceland|denmark|maldives|united states|usa|united arab emirates|uae|qatar|bahamas|bermuda|french polynesia|seychelles)$/i.test(country)) return 35;
  return 22;
}

export interface Worth {
  room: number;
  /** what breakfast for two costs on top; 0 when it comes with the room or the status */
  breakfast: number;
  free: 'rate' | 'status' | 'credit' | null;
  points: { points: number; gbp: number } | null;
  /** a credit a night from the status, past what breakfast takes */
  credit: number;
  real: number;
}
export function worthOf(x: { room: number; included?: boolean; out: number; benefit: Benefit | null; points: Worth['points']; nightCredit?: number | null }): Worth {
  const b = x.benefit, given = b && !b.maybe && !b.one && (b.f === 'always' || b.f === 'choice' || b.f === 'guests');
  const credit = !x.included && !given && b?.f === 'credit' ? x.nightCredit ?? 0 : 0;
  const breakfast = x.included || given ? 0 : Math.max(0, x.out - credit);
  // points are for a later stay, so they never make this one cheaper (Oliver, 2 Jan 2027: "you don't get that £60 back")
  const real = x.room + breakfast;
  return { room: x.room, breakfast, free: x.included ? 'rate' : given ? 'status' : credit ? 'credit' : null, points: x.points, credit, real: Math.round(real) };
}
