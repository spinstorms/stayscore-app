import { fmtNum } from './format';
import { t, tr } from './i18n';
/** Share cards v2 (Nov 2026): the same facts and wording as the website's cards (assets/stayodds-share-card.js). */
import { sharpPhotoUri } from './collections';
import { getPropertyStatusMeta } from './propertyStatus';
import type { StayOddsResult } from './scoring';
import type { Hotel } from './types';

export type ShareFormat = '1:1' | '16:9' | '9:16';
type Src = [string, number, number, number];
interface RawFacts {
  n?: string;
  w?: string;
  b?: string;
  p?: string;
  s?: number;
  g?: Src[];
  c?: string[];
  u?: string;
  ar?: [number, number, string];
  pr?: [number, number, string, string];
  gbp?: number;
  bm?: string;
}
export interface CardFacts {
  id: string;
  name: string;
  where: string;
  brand: string;
  photo: string;
  /** the full-size original of the same picture, drawn over `photo` once it has downloaded */
  sharp?: string | null;
  score: number | null;
  g: Src[];
  reviews: number;
  guest100: number | null;
  crit: string[];
  ours: string | null;
  visited: boolean;
  ar?: [number, number, string];
  pr?: [number, number, string, string];
  gbp: number | null;
  /** gbp is the usual price over a whole year, not a 'from' price */
  usual?: boolean;
  bm: string;
  closed: string;
}
export type Run = { t: string; b?: boolean; c?: string; muted?: boolean };

const SITE = 'https://stayodds.com';
let FACTS: Record<string, RawFacts> | null = null;
let FACTS_P: Promise<Record<string, RawFacts>> | null = null;
export function loadShareFacts(): Promise<Record<string, RawFacts>> {
  if (FACTS) return Promise.resolve(FACTS);
  if (!FACTS_P) {
    FACTS_P = fetch(`${SITE}/data/share-facts.json`)
      .then((r) => (r.ok ? r.json() : {}))
      .catch(() => ({}))
      .then((j) => (FACTS = (j || {}) as Record<string, RawFacts>));
  }
  return FACTS_P;
}

export const num = (n: number) => fmtNum(Number(n || 0));
export const ord = (n: number) => {
  const s = ['th', 'st', 'nd', 'rd'];
  const v = n % 100;
  return n + (s[(v - 20) % 10] || s[v] || s[0]);
};
export const fmtRating = (r: number, scale: number) => {
  const x = Number(r);
  const t = Number.isInteger(x) ? String(x) : x.toFixed(1).replace(/\.0$/, '');
  return `${t}/${Number(scale) === 5 ? 5 : 10}`;
};
export const srcName = (n: string) => (/booking/i.test(n || '') ? 'verified booking guests' : n || 'guests');
const cap = (s: string) => s.replace(/^./, (c) => c.toUpperCase());

export function factsFor(h: Hotel, o: StayOddsResult | null | undefined, raw?: Record<string, RawFacts> | null): CardFacts {
  const f: RawFacts = (raw || FACTS || {})[h.id] || {};
  const odds = (o || {}) as any;
  const score = odds.greatStayOdds != null ? odds.greatStayOdds : f.s != null ? f.s : null;
  let g: Src[] = f.g || [];
  if (!g.length && odds.verifiedGuest && odds.verifiedGuest.rating != null) {
    g = [['Guest reviews', odds.verifiedGuest.rating, odds.verifiedGuest.scale || 10, odds.verifiedGuest.reviewCount || 0]];
  }
  g = g.slice().sort((a, b) => (b[3] || 0) - (a[3] || 0));
  const reviews = g.reduce((t, s) => t + (Number(s[3]) || 0), 0);
  const guest100 = g.length
    ? Math.round(
        reviews > 0
          ? g.reduce((t, s) => t + (Number(s[1]) / Number(s[2] || 10)) * 100 * (Number(s[3]) || 0), 0) / reviews
          : g.reduce((t, s) => t + (Number(s[1]) / Number(s[2] || 10)) * 100, 0) / g.length
      )
    : null;
  let crit = f.c || [];
  if (!crit.length && odds.critic100 != null) crit = [`Critics ${odds.critic100}/100`];
  const ours = f.u && f.u !== 'visited' ? f.u : odds.firstHand && odds.personalScoreLabel ? odds.personalScoreLabel : null;
  const st = getPropertyStatusMeta(h) as any;
  const photo = f.p ? `${SITE}/${f.p}` : (h as any).thumbnail || '';
  return {
    id: h.id,
    name: f.n || h.name,
    where: f.w || [h.location, h.country].filter(Boolean).join(', '),
    brand: f.b || '',
    photo,
    sharp: sharpPhotoUri(h.id, true),
    score,
    g,
    reviews,
    guest100,
    crit,
    ours,
    visited: !!(f.u || odds.firstHand || odds.visited),
    ar: f.ar,
    pr: f.pr,
    gbp: f.gbp || (h as any).priceSnapshot?.nightlyGbp || null,
    bm: f.bm || '',
    closed: st && st.tone === 'danger' ? String(st.operatingStatus || '') : '',
  };
}

export type Pill = Run[];
const B = (t: string): Run => ({ t, b: true });
const T = (t: string): Run => ({ t });
export function rankPills(F: CardFacts): Pill[] {
  const out: Pill[] = [];
  if (F.ar && F.ar[0]) out.push([B(ord(F.ar[0])), T(` of ${F.ar[1]} in ${F.ar[2]}`)]);
  if (F.pr && F.pr[0]) out.push([B(ord(F.pr[0])), T(` of ${F.pr[1]} at ${String(F.pr[2]).replace('–', ' to ')} in ${F.pr[3]}`)]);
  return out;
}
export function singlePills(F: CardFacts): Pill[] {
  const p: Pill[] = F.g.slice(0, 2).map((s) => [B(fmtRating(s[1], s[2])), T(` ${srcName(s[0])}${s[3] ? ` · ${num(s[3])} reviews` : ''}`)]);
  if (F.crit.length) p.push([B('Critics'), T(` ${F.crit[0]}`)]);
  if (F.ours) p.push([B('Our stay'), T(` ${F.ours}`)]);
  p.push(...rankPills(F));
  const pb: Run[] = [];
  if (F.gbp) pb.push(T(F.usual ? 'Usually ' : 'From '), B(`£${num(F.gbp)}`), T(' a night'));
  if (F.bm) pb.push(T(`${pb.length ? ' · ' : ''}best ${F.bm}`));
  if (pb.length) p.push(pb);
  return p;
}
export function colPills(F: CardFacts, max: number): Pill[] {
  const p: Pill[] = [];
  if (F.g.length === 1) {
    const s = F.g[0];
    p.push([B(`${cap(srcName(s[0]))} ${fmtRating(s[1], s[2])}`), T(s[3] ? ` · ${num(s[3])} reviews` : '')]);
  } else if (F.g.length > 1) {
    p.push([B(`Guests ${F.guest100}%`), T(` · ${num(F.reviews)} reviews, ${F.g.length} sources`)]);
  }
  if (F.crit.length) p.push([B('Critics'), T(` ${F.crit[0]}`)]);
  if (F.ours) p.push([B('Our stay'), T(` ${F.ours}`)]);
  p.push(...rankPills(F));
  return p.slice(0, max);
}
export function builtFrom(F: CardFacts): string {
  let s = '';
  if (F.reviews) s = `Built from ${num(F.reviews)} guest reviews (${F.g.map((x) => srcName(x[0])).join(', ')})`;
  else if (F.g.length) s = `Built from guest ratings on ${F.g.map((x) => srcName(x[0])).join(', ')}`;
  const extra: string[] = [];
  if (F.crit.length) extra.push(`critics (${F.crit.slice(0, 2).join(', ')})`);
  if (F.ours) extra.push('our own stay');
  // Oliver 16 Dec: say what the score is built from, never who hasn't reviewed it yet
  if (!s) return extra.length ? `Built from ${extra.join(' and ')}.` : '';
  s += extra.length ? `, plus ${extra.join(' and ')}.` : '.';
  return s;
}

export interface Verdict {
  winner: string | null;
  quiet: string[];
  title: string;
  runs: Run[];
  badge: { id: string; t: string } | null;
}
/** `money` puts prices in the reader's own currency on screen; a shared card stays in pounds for everyone who sees it */
const POUNDS = (gbp: number) => `£${num(gbp)}`;
export function verdictFor(list: CardFacts[], money: (gbp: number) => string = POUNDS): Verdict {
  const out: Verdict = { winner: null, quiet: [], title: '', runs: [], badge: null };
  const scored = list.filter((e) => e.score != null && !e.closed).sort((a, b) => (b.score as number) - (a.score as number));
  const closed = list.filter((e) => e.closed);
  const anyCrit = list.some((e) => e.crit.length);
  const anyVisit = list.some((e) => e.visited);
  if (closed.length) out.runs.push({ t: `${closed[0].name} is ${closed[0].closed}. ` });
  const top = scored[0];
  const second = scored[1];
  if (top && second && (top.score as number) > (second.score as number)) {
    out.winner = top.id;
    out.badge = { id: top.id, t: 'Winner' };
    const margin = (top.score as number) - (second.score as number);
    out.title = list.length === 2 ? `${top.name} wins, ${top.score}% to ${second.score}%` : `${top.name} comes out on top at ${top.score}%`;
    const why: string[] = [];
    if (top.guest100 != null && second.guest100 != null && top.guest100 > second.guest100) {
      const a = top.g[0];
      const b = second.g[0];
      if (a && b && a[0] === b[0]) why.push(`guests on ${srcName(a[0])} rate it ${fmtRating(a[1], a[2])} against ${fmtRating(b[1], b[2])}`);
      else why.push(`guests rate it ${top.guest100}% against ${second.guest100}%`);
    }
    if (top.crit.length && !second.crit.length) why.push(`it has ${top.crit[0]}`);
    else if (top.crit.length && second.crit.length) why.push(`critics back it (${top.crit[0]})`);
    if (top.ours) why.push(`we stayed and scored it ${top.ours}`);
    if (top.reviews > second.reviews * 1.5 && second.reviews) why.push(`${num(top.reviews - second.reviews)} more reviews back it up`);
    out.runs.push({ t: 'The difference: ', b: true }, { t: `${top.name} leads by ` }, { t: t(margin === 1 ? '{0} point' : '{0} points', { 0: margin }), b: true, c: 'accent' });
    // each reason in the reader's language on its own, then joined: joined first, only parts of it were found (26 Dec 2026)
    const said = why.slice(0, 2).map((w) => tr(w));
    out.runs.push({ t: said.length ? `: ${said.length > 1 ? t('{0}, and {1}', { 0: said[0], 1: said[1] }) : said[0]}.` : '.' });
    if (top.gbp && second.gbp && top.gbp !== second.gbp) {
      const d = Math.abs(top.gbp - second.gbp);
      out.runs.push({ t: ` ${t(top.gbp < second.gbp ? "It's also {0} a night cheaper." : 'It costs {0} a night more.', { 0: money(d) })}` });
    }
  } else if (scored.length >= 2) {
    const tied = scored.filter((e) => e.score === top.score);
    const pct = `${top.score}%`;
    if (tied.length < list.length) out.quiet = list.filter((e) => !tied.includes(e)).map((e) => e.id);
    out.title =
      tied.length === list.length
        ? list.length === 2
          ? `A dead heat at ${pct}`
          : `A three-way tie at ${pct}`
        : `Two hotels share the top spot at ${pct}`;
    const tm = tied.slice().sort((a, b) => b.reviews - a.reviews);
    const most = tm[0];
    const next = tm[1];
    out.badge = { id: most.id, t: 'Most reviewed' };
    const priced = tied.filter((e) => e.gbp).sort((a, b) => (a.gbp as number) - (b.gbp as number));
    const cheap = priced[0];
    const dear = priced[1];
    const sents: string[] = [];
    let s1 = '';
    if (most.reviews && next) {
      s1 = tied.length === 2 ? `${most.name} has ${num(most.reviews - next.reviews)} more reviews behind it` : `${most.name} has the most reviews behind it`;
    }
    if (cheap && dear && cheap.gbp !== dear.gbp) {
      const d = money((dear.gbp as number) - (cheap.gbp as number));
      if (cheap === most && s1) s1 += tied.length === 2 ? ` and costs ${d} less a night` : ' and the lowest price';
      else sents.push(tied.length === 2 ? `${cheap.name} is ${d} a night cheaper` : `${cheap.name} has the lowest price`);
    }
    if (s1) sents.unshift(s1);
    const crit = tied.filter((e) => e.crit.length);
    if (crit.length && crit.length < tied.length) sents.push(`${crit[0].name} also has ${crit[0].crit[0]}`);
    out.runs.push({ t: 'The difference: ', b: true }, { t: `${tied.length === 2 ? 'Both' : 'All three'} score ` }, { t: pct, b: true, c: 'accent' });
    out.runs.push({ t: sents.length ? `. ${sents.join('. ')}.` : '.' });
  } else {
    out.title = list.map((e) => e.name).join(' vs ');
    out.runs.push({ t: 'Compare every rating source side by side.' });
  }
  return out;
}
