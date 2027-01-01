/**
 * On-device AI (Dec 2026): Apple Intelligence on iPhone (iOS 26+), Gemini Nano on Android (Pixel 9/10, Galaxy S26
 * and others). Both are free, private and work offline. Older phones and builds without the native functions (before
 * N68/N69) get `available: false` and every AI feature stays hidden.
 *
 * Rule for every feature: the model only rewords, ranks and explains StayOdds' own data (scores, guest and critic
 * figures, our stay notes, live prices fetched by the app). It never supplies a number of its own: any figure shown
 * comes from the data, and the instructions forbid inventing facts.
 */
import { budgetCap, fits, hasWants, lineFits, readWants, reasons, hotelClass, unpackFacts, usualPrice, wholeHotelOnly, type AskExtra, type Wants } from './askRules';
import { isKind } from './hotelKinds';
import { climateFile } from './climateYear';
import { priceYearFile, todayIso } from './priceYear';
import { roundPrice } from './priceYearMath';
import { yearFacts } from './yearFacts';
import { useEffect, useState } from 'react';
import { closeEnough, fuzzyMatch, normText } from './fuzzy';
import { Platform } from 'react-native';
import { getLanguage, LANGUAGES, t } from './i18n';
import { getBestMonths, getGuestProfile, getPartnerPrograms, getRoomTipInfo } from './insights';
import { loadGuestRanks, ordinal } from './ranks';
import { weStayed } from './scoreLogo';
import { computeStayOdds } from './scoring';
import type { Hotel } from './types';

type Bridge = {
  aiStatus?: () => Promise<AIStatus> | AIStatus;
  aiGenerate?: (instructions: string, prompt: string, maxTokens: number, temperature: number) => Promise<string>;
};

export type AIStatus = { available: boolean; engine?: 'apple-intelligence' | 'gemini-nano'; reason?: string };

function bridge(): Bridge | null {
  if (Platform.OS === 'web') return null;
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { requireOptionalNativeModule } = require('expo-modules-core');
    return requireOptionalNativeModule('StayOddsWidgetBridge') as Bridge | null;
  } catch {
    return null;
  }
}

let cached: AIStatus | null = null;
let pending: Promise<AIStatus> | null = null;

export async function aiStatus(force = false): Promise<AIStatus> {
  if (cached && !force && (cached.available || cached.reason !== 'downloading')) return cached;
  if (pending) return pending;
  pending = (async () => {
    const b = bridge();
    if (!b?.aiStatus || !b.aiGenerate) return { available: false, reason: 'build' } as AIStatus;
    try {
      const s = await b.aiStatus();
      return { available: Boolean(s?.available), engine: s?.engine, reason: s?.reason } as AIStatus;
    } catch {
      return { available: false, reason: 'error' } as AIStatus;
    }
  })();
  cached = await pending;
  pending = null;
  return cached;
}

/** Re-checks when the model was still downloading, so the features appear once the phone has it. */
export function useOnDeviceAI(): AIStatus {
  const [s, setS] = useState<AIStatus>(cached || { available: false });
  useEffect(() => {
    let live = true;
    void aiStatus().then((r) => live && setS(r));
    return () => {
      live = false;
    };
  }, []);
  return s;
}

/** The name the model should answer in (the app's language). */
export function languageName(): string {
  const code = getLanguage();
  const names: Record<string, string> = {
    en: 'British English', es: 'Spanish', 'pt-BR': 'Brazilian Portuguese', fr: 'French', de: 'German', it: 'Italian',
    ar: 'Arabic', ja: 'Japanese', id: 'Indonesian', fa: 'Persian', 'zh-Hans': 'Simplified Chinese', ko: 'Korean',
  };
  return names[code] || LANGUAGES.find((l) => l.code === code)?.name || 'British English';
}

const RULES = (extra = '') =>
  [
    'You are the StayOdds assistant inside a luxury hotel comparison app.',
    'Use ONLY the facts given in the prompt. Never add hotels, scores, prices, awards, distances or amenities that are not in the facts.',
    'If the facts do not answer something, say so briefly. Keep every number exactly as given.',
    'Hotel and brand names stay exactly as written. Plain, warm, professional tone; no slang, no hype, no emojis.',
    `Write the answer in ${languageName()}.`,
    extra,
  ]
    .filter(Boolean)
    .join('\n');

/** how a point is written, so the page can draw it as a block (lib/askPoints.ts) */
const POINT = 'each starting with "• ", then a headline of two to four words, then ": ", then one sentence of at most sixteen words.';

/**
 * Tap-to-test on the AI guide page (Oliver, 9 Dec 2026: a Pixel 11 Pro Fold said "Not on this phone"). Skips the status
 * check and asks the model for one word, so the answer shows whether Gemini Nano / Apple Intelligence really runs here,
 * or the exact error Android or iOS gives back. Also re-checks the status, so the line updates once it works.
 */
export async function aiSelfTest(): Promise<{ ok: boolean; status: AIStatus; detail: string; ms: number }> {
  const t0 = Date.now();
  const b = bridge();
  const status = await aiStatus(true).catch(() => ({ available: false, reason: 'error' }) as AIStatus);
  if (!b?.aiGenerate) return { ok: false, status, detail: 'no-bridge', ms: Date.now() - t0 };
  try {
    const out = await Promise.race([
      b.aiGenerate('Reply with exactly one word.', 'Say hello.', 32, 0),
      new Promise<string>((_, rej) => setTimeout(() => rej(new Error('No answer after 30 seconds')), 30000)),
    ]);
    const text = String(out || '').trim();
    if (text) {
      cached = { available: true, engine: status.engine || (Platform.OS === 'ios' ? 'apple-intelligence' : 'gemini-nano') };
      return { ok: true, status: cached, detail: text.slice(0, 60), ms: Date.now() - t0 };
    }
    return { ok: false, status, detail: 'The model answered with nothing', ms: Date.now() - t0 };
  } catch (e: any) {
    return { ok: false, status, detail: String(e?.message || e || 'unknown error').slice(0, 240), ms: Date.now() - t0 };
  }
}

export async function generate(instructions: string, prompt: string, maxTokens = 300, temperature = 0.3): Promise<string> {
  const s = await aiStatus();
  const b = bridge();
  if (!s.available || !b?.aiGenerate) throw new Error('AI unavailable');
  const out = await b.aiGenerate(instructions, prompt.slice(0, 6000), maxTokens, temperature);
  return String(out || '').trim();
}

/**
 * Prices in the AI's facts are in the phone's currency (Oliver, 9 Dec 2026: no dollars for someone in the UK, no yen
 * unless they're in Japan). The stored guide prices ("$850+") are converted with the ECB rates and marked as approximate.
 */
let money: { cur: string; fx: Record<string, number> } | null = null;
async function primeMoney(): Promise<void> {
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { userCurrency } = require('./deviceCurrency') as typeof import('./deviceCurrency');
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { loadAllFx } = require('./perksRates') as typeof import('./perksRates');
    const [cur, fx] = await Promise.all([userCurrency(), loadAllFx()]);
    money = { cur, fx };
  } catch {}
}
const SYM: Record<string, string> = { $: 'USD', '£': 'GBP', '€': 'EUR', '¥': 'JPY' };
const CODE_SYM: Record<string, string> = { GBP: '£', USD: '$', EUR: '€', JPY: '¥', AUD: 'A$', CAD: 'C$', SGD: 'S$', CHF: 'CHF ', AED: 'AED ' };
/** "$850+" → "about £670 a night (approximate conversion)"; unchanged when it has no number or no rate is known */
function localPrice(range: string): string {
  const m = range.replace(/,/g, '').match(/([$£€¥])\s?(\d{2,6})/);
  if (!m || !money) return range;
  const from = SYM[m[1]];
  if (from === money.cur) return range;
  const a = money.fx[from], b = money.fx[money.cur];
  if (!a || !b) return range;
  const v = Math.round(((Number(m[2]) / a) * b) / 10) * 10;
  return `about ${CODE_SYM[money.cur] || money.cur + ' '}${v.toLocaleString('en-GB')} a night (approximate conversion)`;
}

const pct = (v: number | null | undefined) => (typeof v === 'number' && Number.isFinite(v) ? `${Math.round(v)}%` : 'not known');

const clip = (v: unknown, n = 220) => {
  const x = String(v || '').replace(/\s+/g, ' ').trim();
  return x.length > n ? `${x.slice(0, n - 1).trimEnd()}…` : x;
};

/**
 * The extra facts every hotel has, even the ~750 with no write-up of their own (Oliver 10 Dec 2026: "make sure every
 * hotel has data the AIs can read"): critics' and YouTube creators' one-line verdicts, the guest rating on each site,
 * best months, room tip, family / adults-only, loyalty programme, live status. All real StayOdds data.
 */
function moreFacts(h: Hotel): string[] {
  const out: string[] = [];
  const crit = (h.editorialRatings || []).filter((e) => e?.sourceName).slice(0, 4);
  for (const e of crit) out.push(`Critic, ${e.sourceName}: ${typeof e.normalized100 === 'number' ? `${Math.round(e.normalized100)}%` : e.rawScore || ''}${e.takeaway ? ` · "${clip(e.takeaway)}"` : ''}`);
  const yt = (h.youtubeReviews || []).filter((y) => y?.creatorName).slice(0, 3);
  for (const y of yt) out.push(`YouTube review by ${y.creatorName}${y.sentiment ? ` (${y.sentiment})` : ''}${y.takeaway ? `: "${clip(y.takeaway)}"` : ''}`);
  const src = ((h.verifiedGuest?.licensed as any)?.sources || []) as { name?: string; rating?: number; scale?: number; reviewCount?: number }[];
  const sites = src.filter((x) => x?.name && typeof x.rating === 'number').slice(0, 5);
  if (sites.length) out.push(`Guest ratings by site: ${sites.map((x) => `${x.name} ${x.rating}/${x.scale || 5}${x.reviewCount ? ` (${x.reviewCount} reviews)` : ''}`).join('; ')}`);
  else if (h.verifiedGuest?.google?.rating) out.push(`Google rating: ${h.verifiedGuest.google.rating}/5${h.verifiedGuest.google.reviewCount ? ` (${h.verifiedGuest.google.reviewCount} reviews)` : ''}`);
  try {
    const b = getBestMonths(h);
    out.push(`Best time to go: ${b.shortLabel}${b.note ? ` (${b.note})` : ''}`);
  } catch {}
  try {
    const tip = getRoomTipInfo(h);
    if (tip?.text) out.push(`Room tip: ${clip(tip.text)}`);
  } catch {}
  try {
    const g = getGuestProfile(h);
    if (g.adultsOnly) out.push('Adults only.');
    else if (g.familyFriendly) out.push(`Good for families${g.detail ? `: ${g.detail}` : ''}.`);
  } catch {}
  try {
    const p = getPartnerPrograms(h);
    const prog = [p.pointsProgram && `points with ${p.pointsProgram}`, p.preferredProgram && `perks through ${p.preferredProgram}`].filter(Boolean).join(', ');
    if (prog) out.push(`Loyalty: ${prog}`);
  } catch {}
  if (h.propertyStatus?.renovationsExtensions) out.push(`Renovations: ${clip(h.propertyStatus.renovationsExtensions)}`);
  if (h.propertyStatus?.nearbyConstruction) out.push(`Nearby construction: ${clip(h.propertyStatus.nearbyConstruction)}`);
  if (h.coverageType) out.push(`StayOdds coverage: ${h.coverageType}`);
  return out;
}

/** pounds in the person's own money, once the rates are in */
function sayGbp(gbp: number): string {
  const a = money?.fx.GBP;
  const b = money ? money.fx[money.cur] : 0;
  return money && money.cur !== 'GBP' && a && b ? `${CODE_SYM[money.cur] || money.cur + ' '}${roundPrice((gbp / a) * b).toLocaleString('en-GB')}` : `£${gbp.toLocaleString('en-GB')}`;
}

/** the hotel's weather and prices through the year, in the person's own money; nothing when the files can't be read */
async function yearLines(h: Hotel): Promise<string[]> {
  try {
    // no longer than three seconds: an answer without them beats no answer
    const files = Promise.all([climateFile().catch(() => null), priceYearFile().catch(() => null)]);
    const got = await Promise.race([files, new Promise<null>((r) => setTimeout(() => r(null), 3000))]);
    if (!got) return [];
    let best: number[] = [];
    try {
      best = getBestMonths(h).months ?? [];
    } catch {}
    return yearFacts(h.id, best, got[0], got[1], todayIso(), sayGbp);
  } catch {
    return [];
  }
}

/** factSheet plus guest ranks, Michelin dining and water policy from the website's guest-ranks file (single-hotel questions). */
export async function factSheetFull(h: Hotel): Promise<string> {
  // the year goes before the long lines: a phone's model only reads the first 6,000 letters
  const lines = [factSheet(h, true), ...(await yearLines(h)), ...moreFacts(h)];
  try {
    const r = await loadGuestRanks();
    const rk = r?.ranks?.[h.id];
    if (rk?.area) lines.push(`Guest rank: ${ordinal(rk.area.rank)} of ${rk.area.of} in ${rk.area.group}${rk.area.top && rk.area.top !== h.name ? ` (top: ${rk.area.top})` : ''}`);
    if (rk?.price) lines.push(`Guest rank in its price band: ${ordinal(rk.price.rank)} of ${rk.price.of} (${rk.price.group})`);
    const alt = (r?.alternatives?.[h.id] || []).slice(0, 2);
    if (alt.length) lines.push(`Better-rated by guests nearby: ${alt.map((a) => `${a.name} (${a.g}%)`).join('; ')}`);
    const ex = r?.extras?.[h.id];
    if (ex?.dining?.length) lines.push(`Dining: ${ex.dining.slice(0, 3).map((d) => `${d.name} (${d.distinction})`).join('; ')}`);
    if (ex?.waterPolicy?.summary) lines.push(`Drinking water: ${clip(ex.waterPolicy.summary, 160)}`);
    else if (ex?.water?.text) lines.push(`Drinking water: ${clip(ex.water.text, 160)}`);
  } catch {}
  return lines.join('\n');
}

/** Everything the app knows about a hotel, as plain lines (only real data). `brief` keeps it short for many hotels at once. */
export function factSheet(h: Hotel, brief = false): string {
  const o = computeStayOdds(h);
  const g = h.verifiedGuest?.licensed;
  const lines = [
    `Hotel: ${h.name} (id ${h.id})`,
    `Where: ${[h.location, h.country].filter(Boolean).join(', ')}${h.region ? ` · region ${h.region}` : ''}`,
    h.brand ? `Brand: ${h.brand}` : '',
    `StayOdds score: ${pct(o.overallIndex)}`,
    `Critics score: ${pct(o.critic100)}`,
    `Guests score: ${pct(o.guest100)}${g?.reviewCount ? ` from ${g.reviewCount} reviews` : ''}`,
    o.firstHand ? `Our own stay score: ${pct(o.ours100)} (we stayed and filmed it)` : 'We have not stayed here ourselves.',
    o.founderVsMarketLabel ? `StayOdds Gap: ${o.founderVsMarketLabel}` : '',
    h.priceRange ? `Price from: ${localPrice(h.priceRange)}` : '',
    h.verdict ? `Verdict: ${h.verdict}` : '',
    h.standout ? `Why people love it: ${h.standout}` : '',
    h.watchOut ? `Know before you book: ${h.watchOut}` : '',
    h.whereWeDiffer ? `Where we differ from other reviews: ${h.whereWeDiffer}` : '',
    beachFact(h) ? `Beach or reef: ${beachFact(h)}` : '',
    h.keyFacts?.poolHeating ? `Pool: ${h.keyFacts.poolHeating}` : '',
    h.keyFacts?.transferLogistics ? `Getting there: ${h.keyFacts.transferLogistics}` : '',
    h.keyFacts?.renovationYear ? `Last renovated: ${h.keyFacts.renovationYear}` : '',
    // awards are { label, awardBody, year } (the old a.name / a.title never existed, so the AI never saw a hotel's awards)
    (h.officialAwards || []).length ? `Awards: ${(h.officialAwards || []).map((a) => [a.label, a.awardBody && !String(a.label || '').includes(a.awardBody) ? `(${a.awardBody})` : ''].filter(Boolean).join(' ')).filter(Boolean).slice(0, 5).join('; ')}` : '',
    (h.redFlags || []).length ? `Red flags: ${(h.redFlags || []).slice(0, 4).join('; ')}` : '',
    h.propertyStatus?.operatingStatus ? `Status: ${h.propertyStatus.operatingStatus}` : '',
    ...(brief ? [] : moreFacts(h)),
  ];
  return lines.filter(Boolean).join('\n');
}

/**
 * When the phone's model can't answer, the answer comes straight from the hotel's StayOdds data instead of an error
 * (QA 12 Dec: "Couldn't answer that just now" in the simulator, where Apple Intelligence's safety model is missing:
 * "SensitiveContentAnalysisML error 15"; a phone can fail the same way). On the phone only: never a paid call.
 */
const tidyLine = (v?: string | null) => String(v || '').replace(/\.?\s*•\s*/g, '. ').replace(/\s*—\s*/g, ', ').replace(/\s*–\s*/g, '-').replace(/\s+/g, ' ').replace(/[.\s]+$/, '').trim();
export function plainHotelAnswer(h: Hotel, topic = ''): string {
  const q = norm(topic);
  const o = computeStayOdds(h);
  const lines: string[] = [];
  if (o.overallIndex != null) lines.push(t('{0} scores {1} on StayOdds.', { 0: h.name, 1: pct(o.overallIndex) }));
  if (o.guest100 != null && o.critic100 != null) lines.push(t('Guests rate it {0} and critics {1}.', { 0: pct(o.guest100), 1: pct(o.critic100) }));
  const k = h.keyFacts || {};
  const best = (() => {
    try {
      return getBestMonths(h).shortLabel;
    } catch {
      return '';
    }
  })();
  if (/(famil|kid|child|children)/.test(q)) {
    try {
      const g = getGuestProfile(h);
      if (g.adultsOnly) lines.push(t('Adults only, so not one for children.'));
      else if (g.familyFriendly) lines.push(g.detail ? t('Good for families: {0}', { 0: tidyLine(g.detail) }) : t('Good for families.'));
    } catch {}
  }
  if (/pool/.test(q) && k.poolHeating) lines.push(t('Pool: {0}.', { 0: tidyLine(k.poolHeating) }));
  if (/(beach|sea|ocean|swim|reef|snorkel|sand)/.test(q) && beachFact(h)) lines.push(t('Beach: {0}.', { 0: tidyLine(beachFact(h)!) }));
  if (/(airport|transfer|get there|getting there|arrive|flight)/.test(q) && k.transferLogistics) lines.push(t('Getting there: {0}.', { 0: tidyLine(k.transferLogistics) }));
  if (/(price|cost|expensive|cheap|value|budget|money|afford)/.test(q) && h.priceRange) lines.push(t('Price guide: {0}.', { 0: tidyLine(h.priceRange) }));
  if (/(renovat|refurb|dated|new|old)/.test(q) && k.renovationYear) lines.push(t('Last renovated in {0}.', { 0: String(k.renovationYear) }));
  if (h.standout) lines.push(t('Stands out for: {0}.', { 0: tidyLine(h.standout) }));
  if (h.watchOut) lines.push(t('Watch out for: {0}.', { 0: tidyLine(h.watchOut) }));
  if (best) lines.push(t('Best time to go: {0}.', { 0: tidyLine(best) }));
  return lines.join('\n');
}

/** The model's answer, or the plain StayOdds-data answer when the model fails or says nothing. */
async function orPlain(run: () => Promise<string>, plain: () => string): Promise<string> {
  try {
    const out = await run();
    if (out.trim()) return out;
  } catch {}
  const p = plain();
  if (!p) throw new Error('no answer');
  return p;
}

/** "Is it right for me?": three short bullets for who is travelling, from the hotel's own data. */
export async function rightForMe(h: Hotel, who: string): Promise<string> {
  await primeMoney();
  return orPlain(
    async () =>
      generate(
        RULES(`Answer with exactly three lines, ${POINT} Each about a different thing. Then one last line starting with "Bottom line:", at most twelve words.`),
        `Traveller: ${who}\nIs this hotel a good fit for them? Weigh what matters to this traveller.\n\nFACTS\n${await factSheetFull(h)}`,
        260
      ),
    () => plainHotelAnswer(h, who)
  );
}

/** A free question about one hotel, answered only from its facts. */
export async function askAboutHotel(h: Hotel, question: string): Promise<string> {
  await primeMoney();
  return orPlain(
    async () => generate(RULES(`First one line starting with "Bottom line:" that answers the question in at most sixteen words. Then up to three lines, ${POINT} Only points that help answer the question.`), `Question: ${question.slice(0, 300)}\n\nFACTS\n${await factSheetFull(h)}`, 260),
    () => plainHotelAnswer(h, question)
  );
}

/** Head-to-head: why one wins, in plain words, from both fact sheets. */
export async function whyAbeatsB(a: Hotel, b: Hotel, who?: string): Promise<string> {
  await primeMoney();
  return orPlain(
    async () =>
      generate(
        RULES(`First one line starting with "Bottom line:" that names the winner for this traveller and why, at most sixteen words. Then exactly three lines with the trade-offs, ${POINT} Use the scores exactly as given.`),
        `${who ? `Traveller: ${who}\n` : ''}Compare these two hotels.\n\nHOTEL A\n${[factSheet(a, true), ...(await yearLines(a))].join('\n').slice(0, 2700)}\n\nHOTEL B\n${[factSheet(b, true), ...(await yearLines(b))].join('\n').slice(0, 2700)}`,
        320
      ),
    () => {
      const oa = computeStayOdds(a).overallIndex;
      const ob = computeStayOdds(b).overallIndex;
      if (oa == null || ob == null) return '';
      const [w, l, ow, ol] = oa >= ob ? [a, b, oa, ob] : [b, a, ob, oa];
      const out = [t('{0} comes out ahead on StayOdds: {1} against {2}.', { 0: w.name, 1: pct(ow), 2: pct(ol) })];
      if (w.standout) out.push(`${w.name}: ${tidyLine(w.standout)}.`);
      if (l.standout) out.push(`${l.name}: ${tidyLine(l.standout)}.`);
      return out.join('\n');
    }
  );
}

// ---------- Ask StayOdds: plain-language search over the app's own hotels ----------

export type AskFilters = {
  place?: string;
  /** plain-words search only: any of these countries ("the Alps" = Switzerland, Austria …) */
  countries?: string[];
  country?: string;
  brand?: string;
  keywords?: string[];
  firstHandOnly?: boolean;
  guestsAboveCritics?: boolean;
  sort?: 'score' | 'guests' | 'critics' | 'ours' | 'gap';
  /** set from the request's own words: a beach / ski stay is a hard rule on every search step */
  beach?: boolean;
  ski?: boolean;
  /** month named in the request (1-12): ranks hotels at their best then */
  month?: number;
  /** "northern lights" / "aurora": only places far enough north (or south) to see them, a hard rule on every step */
  aurora?: 'north' | 'south';
  /** "Scotland", "Wales" or "England" within the United Kingdom */
  nation?: string;
  /** a hotel in a city, when the request names no place ("a city hotel with a rooftop bar") */
  city?: boolean;
  /** class, price and features asked for (lib/askRules.ts): a hard rule on every search step */
  want?: Wants;
};

function parseJson<T>(raw: string): T | null {
  const m = raw.match(/\{[\s\S]*\}|\[[\s\S]*\]/);
  if (!m) return null;
  try {
    return JSON.parse(m[0]) as T;
  } catch {
    return null;
  }
}

/** Step 1: the model turns the request into filters (JSON only). Always answers in English keys. */
export async function queryToFilters(query: string): Promise<AskFilters> {
  const raw = await generate(
    [
      'Convert a hotel search request into JSON filters. Reply with JSON only, no other text.',
      'Keys (all optional): place (city, island or area, in English), country (in English), brand,',
      'keywords (up to 6 short English words for features such as "adults-only", "overwater", "ski", "beach", "family", "spa", "infinity pool", "quiet", "safari"),',
      'firstHandOnly (true if they want hotels StayOdds stayed in or filmed), guestsAboveCritics (true if they want hotels guests rate above critics),',
      'sort: one of "score","guests","critics","ours","gap".',
      'The request may be in any language; output English values.',
    ].join(' '),
    query.slice(0, 400),
    160,
    0.1
  );
  const f = parseJson<AskFilters>(raw) || {};
  if (f.keywords && !Array.isArray(f.keywords)) f.keywords = [];
  return f;
}

const norm = (s?: string | null) =>
  (s || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '');

/** True when `words` appears in `text` as whole words (both already normalised). */
function hasWords(text: string, words: string): boolean {
  const i = text.indexOf(words);
  if (i < 0) return false;
  const re = new RegExp(`(^|[^a-z0-9])${words.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}($|[^a-z0-9])`);
  return re.test(text);
}

/**
 * "Quiet beach hotel in Bali" listed Aloft Kuta and Capella Ubud (QA 12 Dec 2026). A beach request drops hotels in
 * inland places and lifts hotels whose own facts mention a beach; "quiet" is a preference rather than a filter (few
 * write-ups use the word), so it ranks party districts lower instead of needing the word in the text.
 */
const BEACH_FACTS = /(beach|beachfront|oceanfront|seafront|on the sand|lagoon|overwater|private bay|cove)/;
const PARTY_PLACES = /(^|[^a-z])(kuta|legian|seminyak|patong|playa d.?en bossa|san antonio|magaluf|khao san|pattaya)([^a-z]|$)/;
const QUIET_WORDS = new Set(['quiet', 'peaceful', 'secluded', 'tranquil', 'calm']);
const BEACH_WORDS = new Set(['beach', 'beaches', 'beachfront', 'seaside', 'oceanfront', 'sea', 'ocean', 'island', 'coast', 'coastal', 'seafront', 'beach hotel', 'beach resort']);
const SKI_WORDS = new Set(['ski', 'skiing', 'ski-in', 'ski in', 'ski resort', 'ski chalet', 'slopes', 'snow']);

/**
 * QA 12 Dec 2026: "quiet beach hotel in May" put Hideaway Montestyria (a chalet in Styria, Austria) top at 100%: its
 * listing facts say "Private beach with snorkeling", and once the looser search steps dropped the feature words any
 * hotel could rank. A beach request is now a hard rule on every step: never a hotel in a country with no sea, in the
 * mountains or one whose facts say Alpine; it needs a real beach sign (its own beach fact, or beach / sea / island /
 * coast in its name, place or write-up). A ski request is the same the other way round.
 */
const BEACH_QUERY = /(^|[^a-z])(beach|beaches|beachfront|seaside|sea|ocean|oceanfront|seafront|island|islands|coast|coastal|by the sea|on the sand)([^a-z]|$)/;
const SKI_QUERY = /(^|[^a-z])(ski|skiing|ski-in|slopes|snow|apres|apres-ski)([^a-z]|$)/;
/** Oliver 17 Dec 2026: "snow and northern lights" listed Styria, Andorra and Zermatt, where you can't see them */
const AURORA_QUERY = /(^|[^a-z])(northern lights|aurora|auroras|aurora borealis|polar lights)([^a-z]|$)/;
const SOUTH_AURORA_QUERY = /(^|[^a-z])(southern lights|aurora australis)([^a-z]|$)/;
/** in the aurora zone: about 62 degrees and up (Lapland, northern Norway and Sweden, Iceland, Alaska, northern Canada) */
const AURORA_LAT = 62;
/** features a "why it fits" line may only claim when the hotel's facts back them up */
const CLAIM_WORDS: [RegExp, RegExp | 'aurora'][] = [
  [/(^|[^a-z])(beach|beachfront|private beach)/, /(beach|sand|seafront|oceanfront)/],
  [/snorkel|diving|scuba|reef/, /snorkel|diving|dive|scuba|reef/],
  [/overwater/, /overwater/],
  [/(^|[^a-z])(ski|skiing|slopes|piste)/, /(^|[^a-z])(ski|skiing|slopes|piste|alpine)/],
  [/northern lights|aurora|southern lights/, 'aurora'],
  [/safari|game drive/, /safari|game drive|wildlife/],
  [/(^|[^a-z])golf/, /golf/],
  [/vineyard|winery/, /vineyard|winery|wine estate/],
  [/infinity pool/, /infinity pool/],
];
const AURORA_WORDS = new Set(['northern lights', 'northern', 'lights', 'aurora', 'auroras', 'aurora borealis', 'southern lights', 'polar lights', 'snow', 'snowy']);
/** with the northern lights, snow means a polar winter, not a ski resort; these still ask for skiing */
const REAL_SKI_QUERY = /(^|[^a-z])(ski|skiing|ski-in|slopes|piste|pistes|apres|apres-ski)([^a-z]|$)/;
const LANDLOCKED = /(^|[^a-z])(austria|switzerland|liechtenstein|andorra|luxembourg|czech|czechia|slovakia|hungary|serbia|north macedonia|kosovo|belarus|moldova|san marino|vatican|armenia|mongolia|nepal|bhutan|laos|afghanistan|tajikistan|kyrgyzstan|uzbekistan|turkmenistan|kazakhstan|bolivia|paraguay|rwanda|uganda|botswana|zambia|zimbabwe|malawi|lesotho|eswatini|swaziland|ethiopia|south sudan|chad|niger|mali|burkina faso|burundi|central african)([^a-z]|$)/;
const MOUNTAIN_PLACES = /(^|[^a-z])(alps|alpine|tyrol|tirol|styria|steiermark|salzburg|bavaria|bayern|dolomites|dolomiti|engadin|st\.? moritz|zermatt|gstaad|verbier|courchevel|megeve|chamonix|val d.?isere|meribel|cortina|kitzbuhel|lech|ischgl|aspen|vail|telluride|jackson hole|park city|whistler|banff|niseko|hakuba|himalaya|blackheath|blue mountains|kranjska gora|black forest|schwarzwald)([^a-z]|$)/;
const SKI_PLACES = /(^|[^a-z])(alps|tyrol|tirol|arlberg|dolomites|dolomiti|engadin|st\.? moritz|zermatt|gstaad|verbier|villars|crans.montana|saas.fee|davos|klosters|andermatt|courchevel|megeve|chamonix|val d.?isere|val thorens|meribel|les arcs|tignes|cortina|madonna di campiglio|kitzbuhel|lech|zurs|ischgl|st\.? anton|obergurgl|solden|saalbach|schladming|kranjska gora|reit im winkl|garmisch|aspen|vail|beaver creek|telluride|jackson hole|park city|deer valley|big sky|whistler|banff|lake louise|niseko|hakuba|furano|andorra)([^a-z]|$)/;
const MOUNTAIN_NAMES = /(chalet|alpin|alpine|(^|[^u])berg|bergchalet|almhof|alm |hutte|huette|hüttenhof|mountain|ski lodge|skihotel|gletscher|glacier)/;
const BEACH_SIGN = /(^|[^a-z])(beach|beaches|beachfront|oceanfront|seafront|seaside|on the sand|lagoon|overwater|ocean|island|islands|isla|ilha|isle|atoll|coast|coastal|bay|cove|reef|marina|seaview|sea view|by the sea|playa|praia|plage|spiaggia|riviera|cays?|keys?)([^a-z]|$)/;
const MONTHS: Record<string, number> = { january: 1, february: 2, march: 3, april: 4, may: 5, june: 6, july: 7, august: 8, september: 9, october: 10, november: 11, december: 12 };
/** the stock beach lines from the booking feed ("Direct beachfront access"): Villa Contessa on a lake near Berlin and a
 * chalet in Styria carry them too, so on their own they only count near the coast */
const STOCK_BEACH = /^(private beach with snorkeling\/diving access|private beach area|beachfront with snorkeling\/diving|direct beachfront access|direct beachfront \/ coastal access)$/;

/**
 * The hotel's beach line, unless it is the booking feed's stock line on a hotel with no sea (Oliver 17 Dec 2026: Ask
 * said a Styrian chalet "offers a private beach with snorkeling/diving access")
 */
function beachFact(h: Hotel): string | undefined {
  const raw = h.keyFacts?.beachOrReef;
  if (!raw) return undefined;
  if (STOCK_BEACH.test(norm(raw).trim()) && LANDLOCKED.test(norm(h.country))) return undefined;
  return raw;
}

/** True when the hotel could really be a ski stay. */
function skiOk(h: Hotel): boolean {
  const where = norm(`${h.location} ${h.country} ${h.region}`);
  const name = norm(h.name);
  const fact = norm(h.keyFacts?.beachOrReef);
  if (SKI_PLACES.test(where) || SKI_PLACES.test(name) || /(alpine|ski)/.test(fact)) return true;
  // a chalet or Alm in a ski country (a "Hotel Chalet" in Tennessee is not a ski stay)
  if (MOUNTAIN_NAMES.test(name) && /(^|[^a-z])(austria|switzerland|liechtenstein|andorra|france|italy|germany|slovenia|norway|japan|canada)([^a-z]|$)/.test(norm(h.country)) && !BEACH_SIGN.test(where)) return true;
  return hasWordsLoose(norm(`${h.standout} ${h.verdict} ${h.watchOut}`), 'ski') || /(slopes|piste|apres)/.test(norm(`${h.standout} ${h.verdict}`));
}

/** Whole-word match that also accepts a plural or -ing ("chalet" finds "Chalets", "ski" finds "skiing", not "Kempinski"). */
function hasWordsLoose(text: string, word: string): boolean {
  if (!text.includes(word)) return false;
  const re = new RegExp(`(^|[^a-z0-9])${word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(s|es|ing)?($|[^a-z0-9])`);
  return re.test(text);
}

let askFacts: Record<string, string> | null = null;
/** what the rules need to know about a hotel beyond its own page: usual price, what guests like, families or adults only */
function askExtra(h: Hotel): AskExtra {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  askFacts ??= (require('../assets/data/ask-facts.json') as { h: Record<string, string> }).h;
  // an adults-only pool is not an adults-only hotel, and "few families" in the warnings is not a family hotel
  const own = { ...h, verdict: wholeHotelOnly(h.verdict), standout: wholeHotelOnly(h.standout) };
  const adultsOnly = getGuestProfile({ ...own, watchOut: wholeHotelOnly(h.watchOut) }).adultsOnly;
  return { adultsOnly, family: !adultsOnly && getGuestProfile({ ...own, watchOut: '' }).familyFriendly, facts: unpackFacts(askFacts[h.id]) };
}

/** Step 2: filter and rank locally (real data only). `part`: hotels with only some of the features asked for. */
export function applyFilters(hotels: Hotel[], f: AskFilters, limit = 8, part = false): Hotel[] {
  const place = norm(f.place);
  const country = norm(f.country);
  const brand = norm(f.brand);
  const allKws = (f.keywords || []).map(norm).filter(Boolean).slice(0, 6);
  const wantsQuiet = allKws.some((k) => QUIET_WORDS.has(k));
  const wantsBeach = Boolean(f.beach) || allKws.some((k) => BEACH_WORDS.has(k));
  // "Mexico" means the country: the region "Mexico & Caribbean" brought in Antigua and Saint Lucia
  const isCountry = Boolean(place) && hotels.some((h) => norm(h.country) === place);
  const wantsSki = Boolean(f.ski) || allKws.some((k) => SKI_WORDS.has(k) && !(f.aurora && AURORA_WORDS.has(k)));
  // quiet-type words rank rather than filter; beach / ski are checked by beachOk / skiOk; months only rank; the rest
  // must appear in the hotel's own words
  const kws = allKws.filter((k) => !QUIET_WORDS.has(k) && !(wantsBeach && BEACH_WORDS.has(k)) && !(wantsSki && SKI_WORDS.has(k)) && !(f.aurora && AURORA_WORDS.has(k)) && !MONTHS[k]);
  const month = f.month || allKws.map((k) => MONTHS[k]).find(Boolean);
  const want = f.want && hasWants(f.want) ? f.want : null;
  const found = hotels
    .filter((h) => !h.propertyStatus?.operatingStatus || !/closed/i.test(h.propertyStatus.operatingStatus))
    .map((h) => {
      const o = computeStayOdds(h);
      const where = norm(`${h.location} ${h.country} ${h.region} ${h.name}`);
      // whole words only: "Bali" must not match Jabali Ridge (Tanzania), Rebali Riads (Morocco) or Chapung Sebali (QA 12 Dec 2026)
      if (place && !hasWords(isCountry ? norm(`${h.location} ${h.country} ${h.name}`) : where, place)) return null;
      if (country && !norm(`${h.country} ${h.location}`).includes(country)) return null;
      if (f.countries?.length && !f.countries.some((c) => norm(h.country).includes(norm(c)))) return null;
      if (brand && !norm(`${h.brand} ${h.name}`).includes(brand)) return null;
      if (f.firstHandOnly && !weStayed(h)) return null;
      if (f.guestsAboveCritics && !(o.guest100 != null && o.critic100 != null && o.guest100 > o.critic100)) return null;
      if (f.aurora === 'north' && !(typeof h.lat === 'number' && h.lat >= AURORA_LAT)) return null;
      if (f.aurora === 'south' && !(typeof h.lat === 'number' && h.lat <= -42)) return null;
      if (f.nation && !UK_NATION[f.nation]?.(h.lat, h.lng)) return null;
      if (f.city && !isKind(h, 'c')) return null;
      if (wantsBeach && !isKind(h, 'b') && !isKind(h, 's')) return null;
      if (wantsSki && (!skiOk(h) || (!wantsBeach && BEACH_FACTS.test(norm(h.keyFacts?.beachOrReef)) && !MOUNTAIN_PLACES.test(where)))) return null;
      // never the warnings ("Know before you book"): a hotel whose bar is too expensive matched "a great bar" on them
      const text = norm(`${h.name} ${h.verdict} ${h.standout} ${JSON.stringify(h.keyFacts || {})}`);
      const hits = kws.filter((k) => hasWordsLoose(text, k)).length;
      if (kws.length && hits === 0) return null;
      let bonus = 0;
      // a true beach resort before a hotel with sand close by
      if (wantsBeach && isKind(h, 'b')) bonus += 120;
      if (wantsQuiet && PARTY_PLACES.test(where)) bonus -= 150;
      // "in May": hotels at their best that month rank higher (StayOdds' own best-months table)
      if (month && getBestMonths(h).months.includes(month)) bonus += 40;
      const base =
        f.sort === 'guests' ? o.guest100 : f.sort === 'critics' ? o.critic100 : f.sort === 'ours' ? o.ours100 : f.sort === 'gap' ? (o.guest100 ?? 0) - (o.critic100 ?? 0) : o.overallIndex;
      return { h, rank: hits * 100 + bonus + (base ?? 0) };
    })
    .filter(Boolean) as { h: Hotel; rank: number }[];
  let scored = found;
  if (want) {
    const extra = new Map(found.map((x) => [x.h.id, askExtra(x.h)]));
    // cheap means cheap for this place, so the bar is set by the hotels found there
    const cap = budgetCap(found.map((x) => (want.luxury && hotelClass(x.h, extra.get(x.h.id)!) !== 'luxury' ? 0 : usualPrice(x.h, extra.get(x.h.id)!) ?? 0)), want.luxury);
    scored = found.flatMap((x) => {
      const fit = fits(x.h, want, extra.get(x.h.id)!, cap);
      return (part ? fit.part : fit.ok) ? [{ h: x.h, rank: x.rank + fit.points }] : [];
    });
  }
  return scored.sort((a, b) => b.rank - a.rank).slice(0, limit).map((x) => x.h);
}

const PLACE_GROUPS: Record<string, string[]> = {
  scotland: ['United Kingdom'],
  england: ['United Kingdom'],
  wales: ['United Kingdom'],
  alps: ['Switzerland', 'Austria', 'France', 'Italy', 'Germany', 'Slovenia', 'Liechtenstein'],
  caribbean: ['Barbados', 'Saint Lucia', 'St Lucia', 'Jamaica', 'Bahamas', 'Antigua', 'Anguilla', 'Turks and Caicos', 'Grenada', 'St Barth', 'Saint Barth', 'British Virgin Islands', 'Dominican Republic', 'Puerto Rico', 'Aruba', 'Mustique', 'St Vincent', 'Saint Vincent', 'Cayman', 'Nevis', 'Curacao'],
  africa: ['South Africa', 'Kenya', 'Tanzania', 'Botswana', 'Namibia', 'Rwanda', 'Zambia', 'Zimbabwe', 'Uganda', 'Morocco', 'Mauritius', 'Seychelles', 'Madagascar', 'Mozambique', 'Malawi'],
};

/** Scotland, Wales and England by where the hotel stands: "Scotland" listed Thornbury Castle, near Bristol */
const UK_NATION: Record<string, (lat: number, lng: number) => boolean> = {
  scotland: (lat, lng) => lat > 55.05 && (lng < -2.1 || lat > 55.8) && !(lat < 55.4 && lng < -5.9),
  wales: (lat, lng) => lat > 51.35 && lat < 53.5 && lng < -3.05,
  england: (lat, lng) => !UK_NATION.scotland(lat, lng) && !UK_NATION.wales(lat, lng) && !(lat > 54 && lng < -5.4),
};

/**
 * Filters without the AI, for when the phone's model can't answer (no Apple Intelligence or Gemini Nano, or it
 * fails): the longest place name from StayOdds' own hotels that appears in the request, plus feature words.
 */
/** Place names the hotels carry, normalised, longer than 3 letters: countries and regions, and towns (location parts). */
function placeNames(hotels: Hotel[]): { big: Set<string>; all: Set<string> } {
  const big = new Set<string>();
  const all = new Set<string>();
  const clean = (x?: string | null) => norm(x).replace(/[^a-z0-9 -]/g, ' ').replace(/\s+/g, ' ').trim();
  for (const h of hotels) {
    for (const part of [h.country, h.region]) {
      const n = clean(part);
      if (n.length > 3) (big.add(n), all.add(n));
    }
    for (const part of String(h.location || '').split(',')) {
      const n = clean(part);
      if (n.length > 3) all.add(n);
    }
  }
  return { big, all };
}

/**
 * The place name a misspelt word is meant to be ("morrocco" → "morocco", "maldivs" → "maldives"), or null. Short
 * words only match countries and regions, so an ordinary word one letter off a small town ("pools" / Poole) is left.
 */
function closestPlace(word: string, names: { big: Set<string>; all: Set<string> }): string | null {
  if (word.length < 5 || names.all.has(word)) return null;
  const pool = word.length >= 7 ? names.all : names.big;
  const max = word.length >= 7 ? 2 : 1;
  let best: string | null = null;
  for (const n of pool) {
    if (n.includes(' ') || n[0] !== word[0] || Math.abs(n.length - word.length) > max) continue;
    if (closeEnough(word, n, max) && (!best || Math.abs(n.length - word.length) < Math.abs(best.length - word.length))) best = n;
  }
  return best;
}

/**
 * The request with misspelt place names put right, so "best hotel in morrocco" searches Morocco. Without this the place
 * matched nothing, the search dropped it and listed the best hotels anywhere (Mozambique first, Oliver's dad 22 Dec 2026).
 * Ordinary words are left alone: only a word that is not itself a place and sits close to one is changed.
 */
export function fixPlaceTypos(query: string, hotels: Hotel[]): string {
  const names = placeNames(hotels);
  const common = /^(hotel|hotels|resort|resorts|beach|quiet|luxury|cheap|cheaper|family|couple|romantic|best|great|nice|with|near|under|around|march|april|month|summer|winter|spring|autumn|views?|places?|stays?|villas?|chalet|safari|island|islands|city|cities)$/;
  return query.replace(/[A-Za-zÀ-ÿ]{5,}/g, (w) => {
    const n = norm(w);
    // a word for a feature or a class is not a misspelt town
    if (common.test(n) || hasWants(readWants(n))) return w;
    return closestPlace(n, names) ?? w;
  });
}

export function plainFilters(query: string, hotels: Hotel[]): AskFilters {
  const q = ` ${norm(query).replace(/[^a-z0-9 -]/g, ' ')} `;
  const names = new Set<string>();
  for (const h of hotels) {
    for (const part of [h.country, h.region, ...String(h.location || '').split(',')]) {
      const n = norm(part).trim();
      if (n.length > 3) names.add(n);
    }
  }
  let place = '';
  for (const n of names) if (n.length > place.length && q.includes(` ${n} `)) place = n;
  const alias = Object.entries(PLACE_GROUPS).find(([k]) => q.includes(` ${k}`));
  if (alias && !place) return { countries: alias[1], nation: UK_NATION[alias[0]] ? alias[0] : undefined };
  // a hotel brand named in the words ("Four Seasons Bali"), so the plain search keeps to it (QA 12 Dec 2026: it listed
  // any hotel in Bali, and Jabali Ridge in Tanzania, but no Four Seasons)
  let brand = '';
  const qb = q.replace(/\s+/g, ' ');
  for (const h of hotels) {
    // "Luxury Collection hotel" is The Luxury Collection
    const b = norm(h.brand).replace(/[^a-z0-9 -]/g, ' ').replace(/\s+/g, ' ').trim().replace(/^the (?=\S+ \S)/, '');
    if (b.length > 4 && b.length > brand.length && b !== place && qb.includes(` ${b} `)) brand = b;
  }
  return { place: place || undefined, brand: brand || undefined };
}

/**
 * The model's filters, tidied so one odd value can't empty the list (Oliver 9 Dec, iPad with Apple Intelligence:
 * "Cosy ski chalet hotel in the Alps with a spa" and "Luxury city hotel in Tokyo with a view and a great bar" found
 * nothing, though StayOdds has 32 Tokyo hotels). "Alps" becomes its countries, "Tokyo, Japan" its first part, a brand
 * no StayOdds hotel carries ("luxury") is dropped, and the stayed-in / guests-above-critics switches stay only when the
 * request asks for them.
 */
export function tidyFilters(f: AskFilters, query: string, hotels: Hotel[]): AskFilters {
  const q = ` ${norm(query)} `;
  const out: AskFilters = { ...f };
  // the model copies a misspelt place as typed ("Morrocco"), which matches no hotel: put it right first
  if (out.place) out.place = fixPlaceTypos(out.place, hotels);
  if (out.country) out.country = fixPlaceTypos(out.country, hotels);
  const placeRaw = norm(out.place).trim();
  if (placeRaw) {
    const group = Object.entries(PLACE_GROUPS).find(([k]) => placeRaw.includes(k));
    if (group) {
      out.place = undefined;
      out.countries = group[1];
      out.nation = UK_NATION[group[0]] ? group[0] : undefined;
    } else {
      out.place = placeRaw.split(',')[0].trim() || undefined;
    }
  }
  const countryRaw = norm(out.country).trim();
  if (countryRaw) {
    const group = Object.entries(PLACE_GROUPS).find(([k]) => countryRaw.includes(k));
    if (group) {
      out.country = undefined;
      out.countries = group[1];
      out.nation = UK_NATION[group[0]] ? group[0] : undefined;
    } else out.country = countryRaw.split(',')[0].trim() || undefined;
  }
  if (out.brand) {
    const b = norm(out.brand).trim();
    // describing words the model sometimes files as a brand ("Luxury" would keep only Marriott's Luxury Collection)
    const generic = /^(luxury|luxurious|boutique|five.?star|5.?star|upscale|premium|design|resort|hotel|city|historic|modern)$/;
    if (generic.test(b) || !hotels.some((h) => norm(`${h.brand} ${h.name}`).includes(b))) out.brand = undefined;
  }
  if (out.firstHandOnly && !/(stayed|filmed|visited|first.?hand|been to|your own|you stayed)/.test(q)) out.firstHandOnly = false;
  if (out.guestsAboveCritics && !/(guest|critic|review)/.test(q)) out.guestsAboveCritics = false;
  return out;
}

/** The last Ask with a place in it, and the hotels it showed (kept in memory only, gone when the app restarts). */
let lastAsk: { f: AskFilters; shown: string[]; at: number; want?: Wants } | null = null;
/** what the last request asked for, so the reasons speak about the same things the search checked */
let askWant: Wants = { features: [], praised: [], avoid: [] };
let askAllShown: string | null = null;
/** After a "more" that found nothing new: the place whose hotels have all been shown ("Miami"), else null. */
export function askAllShownPlace(): string | null {
  return askAllShown;
}
/** "more", "any others?", "something cheaper", "similar ones", "what else" … */
const FOLLOW_UP = / (more|other|others|another|else|next|similar|alternatives?|cheaper|also|again) /;
const MORE = / (more|other|others|another|else|next|alternatives?) /;

/** Hard rules read from the request's own words (any step keeps them). */
/** asks for the hotels we stayed in ourselves */
export const asksForOurs = (q: string) => OURS_QUERY.test(` ${norm(q).replace(/[^a-z0-9 -]/g, ' ')} `);
const OURS_QUERY = / (?:filmed|(?:you|stayodds)(?: have| ve)?(?: actually)? (?:stayed|visited|been to|reviewed)|your own (?:stays?|hotels?)|first.?hand) /;
function askMust(q: string): Pick<AskFilters, 'beach' | 'ski' | 'month' | 'aurora' | 'firstHandOnly'> {
  const out: Pick<AskFilters, 'beach' | 'ski' | 'month' | 'aurora' | 'firstHandOnly'> = {};
  // "hotels you filmed in the Maldives" listed hotels we never went to, on every phone with no AI (30 Dec 2026)
  if (OURS_QUERY.test(q)) out.firstHandOnly = true;
  if (BEACH_QUERY.test(q)) out.beach = true;
  if (SOUTH_AURORA_QUERY.test(q)) out.aurora = 'south';
  else if (AURORA_QUERY.test(q)) out.aurora = 'north';
  if (out.aurora ? REAL_SKI_QUERY.test(q) : SKI_QUERY.test(q)) out.ski = true;
  const m = Object.keys(MONTHS).find((k) => new RegExp(`(^|[^a-z])${k}([^a-z]|$)`).test(q));
  if (m) out.month = MONTHS[m];
  return out;
}

/** Words that describe a stay rather than name a hotel or a place. */
const GENERIC_WORDS = new Set([
  'best', 'top', 'good', 'great', 'nice', 'hotel', 'hotels', 'resort', 'resorts', 'stay', 'stays', 'place', 'places', 'the',
  'a', 'an', 'in', 'near', 'around', 'at', 'on', 'to', 'for', 'with', 'and', 'or', 'of', 'me', 'show', 'find', 'want', 'looking',
  'luxury', 'luxurious', 'boutique', 'cheap', 'cheapest', 'affordable', 'budget', 'five', 'star', 'design', 'modern', 'historic',
  'couple', 'couples', 'honeymoon', 'kids', 'friends', 'weekend', 'week', 'night', 'nights', 'trip', 'holiday', 'break',
  'quiet', 'romantic', 'family', 'beach', 'beachfront', 'spa', 'pool', 'pools', 'view', 'views', 'villa', 'villas', 'city',
  'ski', 'safari', 'island', 'islands', 'rooftop', 'bar', 'restaurant', 'food', 'adults', 'only', 'what', 'where', 'is', 'are',
  'which', 'should', 'i', 'we', 'my', 'our', 'can', 'you', 'recommend', 'suggest', 'please', 'any', 'some', 'most', 'rated',
  'more', 'other', 'others', 'another', 'else', 'next', 'similar', 'alternative', 'alternatives', 'cheaper', 'also', 'again',
  'like', 'this', 'that', 'these', 'those', 'one', 'ones', 'something', 'anything', 'there', 'here', 'around', 'than',
  'mountain', 'mountains', 'lake', 'lakes', 'lakeside', 'sea', 'seaside', 'ocean', 'golf', 'wine', 'garden', 'gardens',
  'countryside', 'desert', 'jungle', 'forest', 'river', 'overwater', 'treehouse', 'eco', 'wellness', 'retreat', 'lodge',
  'lodges', 'camp', 'castle', 'chalet', 'chalets', 'riad', 'riads', 'ryokan', 'apartment', 'hostel', 'inn', 'cottage',
  'manor', 'farm', 'vineyard', 'surf', 'diving', 'snorkelling', 'snorkeling', 'hiking', 'walking', 'cosy', 'cozy',
  'small', 'big', 'large', 'new', 'old', 'unique', 'stunning', 'beautiful', 'amazing', 'sunset', 'sunrise', 'northern',
  'lights', 'aurora', 'hot', 'springs', 'onsen', 'all', 'inclusive', 'dog', 'pet', 'friendly', 'accessible', 'infinity',
  'private', 'plunge', 'adults-only', 'kid', 'children', 'party', 'nightlife', 'shopping', 'centre', 'center', 'central',
  'airport', 'station', 'old town', 'town', 'village', 'coast', 'coastal', 'bay', 'cliff', 'cliffs', 'hill', 'hills',
  'stars', 'review', 'reviews', 'guests', 'critics', 'score', 'scores', 'price', 'prices', 'under', 'over', 'less', 'per',
  // how many are going: "for two" listed hotels called The Twenty Two (29 Dec 2026)
  'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'both', 'us', 'person', 'persons', 'people', 'adult', 'long', 'short',
  ...Object.keys(MONTHS),
]);

/**
 * A hotel named in the request ("Capella Bangkok", "four seasons jimbaran"): those hotels, best first, when the words
 * that aren't places or describing words pick out a few hotels by name. Without this a hotel's own name only found
 * hotels if it happened to contain a place.
 */
export function hotelsNamedIn(query: string, hotels: Hotel[], limit = 8): Hotel[] {
  // the words after "in" / "near" are the place you want, not a hotel's name ("best hotel in morroko")
  const asked = placeAskedFor(query);
  const askedWords = new Set(asked ? asked.split(' ') : []);
  const words = normText(query).split(' ').filter((w) => w && !GENERIC_WORDS.has(w) && !askedWords.has(w));
  if (!words.length) return [];
  const names = placeNames(hotels);
  // at least one word must be neither a place nor a describing word: that's the hotel's own name
  // ("collection" ends hundreds of names: "Luxury Collection" is a brand, never one hotel's name)
  const nameWords = words.filter((w) => w.length >= 3 && w !== 'collection' && !names.all.has(w) && !closestPlace(w, names));
  if (!nameWords.length) return [];
  // a word for a feature is never a misspelt name ("sauna" found Mauna Lani)
  // close matches only: the start of a word in the hotel's name, or one letter off a whole word of five or more
  const wordHit = (w: string, hw: string[]) => hw.some((x) => x.startsWith(w) || (w.length >= 5 && !hasWants(readWants(w)) && x.length >= 5 && closeEnough(w, x, 1)));
  // "hideaway in Bali" is not a Hideaway in the Maldives: a name counts only in the place that was asked for
  const at = asked && knownPlace(asked, hotels) ? plainFilters(fixPlaceTypos(asked, hotels), hotels) : null;
  const there = (h: Hotel) =>
    at?.place ? hasWords(norm(`${h.location} ${h.country} ${h.region} ${h.name}`), at.place) : at?.countries?.length ? at.countries.some((c) => norm(h.country).includes(norm(c))) : true;
  const hits = hotels.filter((h) => {
    const nameW = normText(`${h.name} ${h.brand || ''}`).split(' ');
    const allW = [...nameW, ...normText(`${h.location || ''} ${h.country || ''}`).split(' ')];
    return nameWords.every((w) => wordHit(w, nameW)) && words.every((w) => wordHit(w, allW)) && there(h);
  });
  if (!hits.length || hits.length > 20) return [];
  const want = words.join(' ');
  return hits
    .map((h) => ({ h, s: computeStayOdds(h).overallIndex ?? 0, exact: normText(h.name).includes(want) ? 1 : 0 }))
    .sort((a, b) => b.exact - a.exact || b.s - a.s)
    .slice(0, limit)
    .map((x) => x.h);
}

/** The place the request asks about ("... in Morroco with a pool" → "morroco"), when it names one after in/near/to. */
function placeAskedFor(query: string): string | null {
  const q = ` ${normText(query)} `;
  const m = q.match(/ (?:in|near|around|to|at|on|visit|visiting) (?:the )?([a-z][a-z ]{2,40}?)(?= (?:with|without|for|that|under|below|in|during|this|next|from|and|where) | $)/g);
  if (!m) return null;
  const last = m[m.length - 1].trim().replace(/^(?:in|near|around|to|at|on|visit|visiting) (?:the )?/, '');
  const words = last.split(' ').filter((w) => !GENERIC_WORDS.has(w));
  return words.length ? words.join(' ') : null;
}

/** Is this phrase a place StayOdds has hotels in (as typed, or once a small typo is put right)? */
function knownPlace(phrase: string, hotels: Hotel[]): boolean {
  const names = placeNames(hotels);
  if (names.all.has(phrase) || Object.keys(PLACE_GROUPS).some((k) => phrase.includes(k))) return true;
  const fixed = normText(fixPlaceTypos(phrase, hotels));
  if (names.all.has(fixed)) return true;
  // every word a place, or the phrase finds hotels by name or brand ("Four Seasons")
  return fixed.split(' ').every((w) => names.all.has(w)) || hotels.some((h) => fuzzyMatch(`${h.name} ${h.brand || ''}`, fixed));
}

/** Places and hotels that look like what was typed, for "Did you mean…": closest spelling first, then most hotels. */
export function didYouMean(phrase: string, hotels: Hotel[], max = 4): string[] {
  const p = normText(phrase);
  if (p.length < 3) return [];
  const labels = new Map<string, { label: string; count: number; big: boolean }>();
  const add = (raw: string | null | undefined, big: boolean, country?: string | null) => {
    const name = String(raw || '').trim();
    // a town shows its country too ("Porvoo, Finland"), so you can tell where each guess is
    const label = !big && country && normText(country) !== normText(name) ? `${name}, ${country}` : name;
    const k = normText(name);
    if (k.length < 3) return;
    const cur = labels.get(k);
    if (cur) {
      cur.count += 1;
      if (big && !cur.big) (cur.big = true, cur.label = name);
    } else labels.set(k, { label, count: 1, big });
  };
  for (const h of hotels) {
    add(h.country, true);
    add(h.region, true);
    for (const part of String(h.location || '').split(',')) add(part, false, h.country);
  }
  const dist = (a: string, b: string) => {
    for (let d = 0; d <= 4; d++) if (closeEnough(a, b, d)) return d;
    return 99;
  };
  const maxD = p.length >= 6 ? 3 : 2;
  const scored: { label: string; rank: number }[] = [];
  labels.forEach((v, k) => {
    let d = dist(p, k);
    if (d > maxD) d = p.length >= 4 && k.startsWith(p.slice(0, 3)) && Math.abs(k.length - p.length) <= 3 ? maxD + 0.5 : 99;
    // countries and regions, and places with many StayOdds hotels, come first among equally close spellings
    if (d < 99) scored.push({ label: v.label, rank: d - (v.big ? 0.75 : 0) - Math.min(0.5, Math.log10(v.count) / 4) });
  });
  for (const h of hotels) {
    const n = normText(h.name);
    if (n.split(' ').some((w) => w.length >= 4 && dist(p, w) <= 1)) scored.push({ label: h.name, rank: 1.5 });
  }
  scored.sort((a, b) => a.rank - b.rank);
  const out: string[] = [];
  for (const x of scored) if (!out.some((o) => normText(o) === normText(x.label))) out.push(x.label);
  return out.slice(0, max);
}

/**
 * For any search box: the place asked for ("... in morroko") when StayOdds doesn't know it, with what it might be.
 * `nothingFound`: the search came back empty, so a short request (one to three words) is checked as a whole too.
 */
export function searchUnsure(query: string, hotels: Hotel[], nothingFound = false): { asked: string; options: string[] } | null {
  const asked = placeAskedFor(query);
  if (asked && !knownPlace(asked, hotels)) return { asked, options: didYouMean(asked, hotels) };
  if (!nothingFound) return null;
  const words = normText(query).split(' ').filter((w) => w && !GENERIC_WORDS.has(w));
  if (!words.length || words.length > 3) return null;
  const phrase = words.join(' ');
  return { asked: phrase, options: didYouMean(phrase, hotels) };
}

/** After a search that wasn't sure where you meant: the place as typed and what it might be (else null). */
let askUnsure: { asked: string; options: string[] } | null = null;
export function askUnsurePlace(): { asked: string; options: string[] } | null {
  return askUnsure;
}

/** An amount in another currency as pounds, at the app's own rates when it has them. */
const toGbp = (n: number, unit: string): number | undefined => {
  const cur = SYM[unit] || ({ usd: 'USD', dollars: 'USD', eur: 'EUR', euros: 'EUR' } as Record<string, string>)[unit];
  const a = money?.fx.GBP;
  const b = cur && money?.fx[cur];
  return a && b ? (n / b) * a : undefined;
};

/**
 * Class, price and features asked for. The request's own words decide; the model's keywords help only with a request in
 * another language, or for words the request really has, so the model can't add a wish nobody made.
 */
function wantsFrom(query: string, ai: AskFilters | null, where: (string | undefined)[]): { want: Wants; rest: string[] } {
  // "Bar Harbor" is a place, not a bar, and "Luxury Collection" a brand
  let words = ` ${norm(query)} `;
  for (const p of where) if (p && norm(p).length > 3) words = words.replace(new RegExp(`(^|[^a-z0-9])${norm(p).replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?![a-z0-9])`), '$1 ');
  // norm() takes marks off Japanese and splits Korean letters, so those are read from the request as typed
  const want = readWants(/[^\u0000-\u024f\u2000-\u20cf]/.test(query) ? query : words, toGbp);
  const kws = (ai?.keywords || []).map((k) => norm(String(k))).filter(Boolean).slice(0, 6);
  const foreign = getLanguage() !== 'en' || !hasWants(want);
  const rest: string[] = [];
  for (const k of kws) {
    const more = readWants(k);
    const said = words.includes(k.split(/[ -]/)[0]);
    if (hasWants(more)) {
      if (!foreign || (getLanguage() === 'en' && !said && /^[\u0000-\u024f\u2000-\u20cf]*$/.test(query))) continue;
      want.luxury ||= more.luxury;
      want.budget ||= more.budget;
      for (const x of more.features) if (!want.features.some((y) => y.id === x.id || y.covers?.includes(x.id)) && !want.avoid.some((y) => y.id === x.id)) want.features.push(x);
    } else if (said && k.split(' ').every((x) => !GENERIC_WORDS.has(x))) rest.push(k);
  }
  return { want, rest };
}

/**
 * Ask's search: the model's reading of the place first, then the plain-words one. Class, price and features are the same
 * hard rule on every step (lib/askRules.ts), so a looser step can never bring back a hotel that does not fit: better few
 * hotels than wrong ones. Only when no hotel has everything do hotels with some of the features come, never one whose
 * notes say a feature is missing.
 */
export function askSearch(query: string, hotels: Hotel[], ai: AskFilters | null, limit = 8): Hotel[] {
  askUnsure = null;
  askAllShown = null;
  const named = hotelsNamedIn(query, hotels, limit);
  if (named.length) {
    askWant = readWants(query, toGbp);
    lastAsk = { f: { place: undefined }, shown: named.map((h) => h.id), at: Date.now() };
    return named;
  }
  const asked = placeAskedFor(query);
  let unknownPlace = asked && !knownPlace(asked, hotels) ? asked : null;
  query = fixPlaceTypos(query, hotels);
  const plain = plainFilters(query, hotels);
  const tidy = ai ? tidyFilters(ai, query, hotels) : null;
  const q = ` ${norm(query).replace(/[^a-z0-9 -]/g, ' ')} `;
  const hasWhere = (f: AskFilters | null) => Boolean(f && (f.place || f.country || f.countries?.length || f.brand));
  const { want, rest } = wantsFrom(query, ai, [plain.place, plain.brand, tidy?.place, tidy?.brand]);
  askWant = want;
  const must: AskFilters = { ...askMust(q), want };
  // Greg (WhataHotel) 10 Dec: after Miami, "show me more" listed Lombok and the Maldives. A follow-up with no place of
  // its own carries on from the last question's place (for 30 minutes); "more" / "other" also skips hotels already shown
  const prev = lastAsk && Date.now() - lastAsk.at < 30 * 60000 ? lastAsk : null;
  if (prev && FOLLOW_UP.test(q) && !hasWhere(tidy) && !hasWhere(plain)) {
    const carry: AskFilters = { place: prev.f.place, country: prev.f.country, countries: prev.f.countries, brand: prev.f.brand };
    // "any others?" still wants the luxury and the bar it asked for the first time
    const old = prev.want;
    if (old) {
      want.luxury ||= old.luxury;
      want.budget ||= old.budget;
      want.maxPrice ??= old.maxPrice;
      for (const x of old.features) if (!want.features.some((y) => y.id === x.id)) want.features.push(x);
      want.praised = [...new Set([...want.praised, ...old.praised])];
    }
    if (/ cheaper /.test(q)) {
      // cheaper than the middle one of those just shown
      const shown = hotels.filter((h) => prev.shown.includes(h.id)).map((h) => usualPrice(h, askExtra(h)) ?? 0).filter(Boolean).sort((x, y) => x - y);
      if (shown.length) want.maxPrice = Math.min(want.maxPrice ?? Infinity, shown[shown.length >> 1] - 1);
    }
    const skip = new Set(MORE.test(q) ? prev.shown : []);
    const list = applyFilters(hotels.filter((h) => !skip.has(h.id)), { ...prev.f, ...carry, sort: ai?.sort, ...must, beach: must.beach || prev.f.beach, ski: must.ski || prev.f.ski }, limit);
    if (list.length) {
      lastAsk = { f: prev.f, shown: [...skip, ...list.map((h) => h.id)], at: Date.now(), want };
      return list;
    }
    // with a wish in the question there may be more hotels there, just none that fit
    askAllShown = hasWants(want) ? null : carry.place || carry.country || carry.brand || 'there';
    return [];
  }
  const steps: AskFilters[] = [];
  if (tidy) {
    const base = { ...tidy, keywords: rest };
    if (rest.length) steps.push(base);
    steps.push({ ...base, keywords: [] }, { ...base, keywords: [], brand: undefined, firstHandOnly: false, guestsAboveCritics: false });
  }
  steps.push(plain, ...(plain.brand ? [{ ...plain, brand: undefined }] : []));
  // "in Porvo": near enough to a hotel's name to pass as known, but no place came of it
  if (asked && !steps.some(hasWhere) && new RegExp(` (?:in|near) (?:the )?${asked}`).test(` ${normText(query)}`)) unknownPlace = asked;
  if (!steps.some(hasWhere) && / (city|cities) /.test(q)) must.city = true;
  for (const part of want.features.filter((f) => !f.soft).length > 1 ? [false, true] : [false]) {
    for (const step of steps) {
      const f = { ...step, ...must };
      // a place was asked for that we don't know: never answer with hotels from anywhere (Mozambique for "morrocco",
      // Oliver's dad 22 Dec 2026); offer what it might be instead
      if (unknownPlace && !hasWhere(f)) continue;
      const list = applyFilters(hotels, f, limit, part);
      if (list.length) {
        // remember the place for a follow-up; a question with no place doesn't replace the last one
        if (hasWhere(f)) lastAsk = { f, shown: list.map((h) => h.id), at: Date.now(), want };
        else if (prev) lastAsk = prev;
        return list;
      }
    }
  }
  if (unknownPlace) askUnsure = { asked: unknownPlace, options: didYouMean(unknownPlace, hotels) };
  return [];
}

/** Rates for "under $300" and "Usually about $180 a night", waited for only briefly: Ask must answer with no network. */
export async function primeAsk(): Promise<void> {
  await Promise.race([primeMoney().catch(() => {}), new Promise<void>((r) => setTimeout(r, 1200))]);
}

/**
 * Why each hotel fits, straight from its own data: what every phone shows, and what stays when the phone's model says
 * nothing usable. Always about what was asked, and never a complaint ("No lounge/bar" was the reason on a bar search).
 */
export function askReasons(hotels: Hotel[]): Record<string, string> {
  const out: Record<string, string> = {};
  const english = getLanguage() === 'en';
  for (const h of hotels) {
    const lines: string[] = [];
    for (const r of reasons(h, askWant, askExtra(h))) {
      if (r.kind === 'words') {
        const said = t(r.text);
        // hotels' own words with no translation: the plain name of the feature reads better than a line of English
        if (english || said !== r.text || !r.label) lines.push(said);
        else lines.push(t(r.label));
      } else if (r.kind === 'guests') lines.push(t('Guests love: {0}', { 0: r.labels.map((l) => t(l)).join(', ') }));
      else if (r.kind === 'has') lines.push(r.labels.map((l) => t(l)).join(', '));
      else if (r.kind === 'price') lines.push(t('Usually about {0} a night.', { 0: sayGbp(r.gbp) }).replace(/[.。]$/, ''));
      else lines.push(r.text);
    }
    if (lines.length) out[h.id] = [...new Set(lines)].slice(0, 2).join(' • ');
  }
  return out;
}

/** The facts a reason may be made from: no warnings, no red flags, so the model has no complaint to quote. */
function goodFacts(h: Hotel, why?: string): string {
  return [
    `Hotel: ${h.name} (id ${h.id})`,
    `Where: ${[h.location, h.country].filter(Boolean).join(', ')}`,
    h.brand ? `Brand: ${h.brand}` : '',
    why ? `Fits because: ${why}` : '',
    h.verdict ? `Verdict: ${h.verdict}` : '',
    h.standout ? `Why people love it: ${h.standout}` : '',
    beachFact(h) ? `Beach or reef: ${beachFact(h)}` : '',
    h.keyFacts?.poolHeating ? `Pool: ${h.keyFacts.poolHeating}` : '',
    (h.officialAwards || []).length ? `Awards: ${(h.officialAwards || []).map((a) => a.label).filter(Boolean).slice(0, 3).join('; ')}` : '',
  ]
    .filter(Boolean)
    .join('\n');
}

/** Step 3: one short "why it fits" line per result, from each hotel's facts. Missing lines are simply left out. */
export async function whyEachFits(query: string, hotels: Hotel[]): Promise<Record<string, string>> {
  if (!hotels.length) return {};
  // a line in another language can't be checked for complaints, so there the hotel's own data does the talking
  if (getLanguage() !== 'en' && hasWants(askWant)) return {};
  const plainWhy = askReasons(hotels);
  const aurora = AURORA_QUERY.test(` ${norm(query)} `) || SOUTH_AURORA_QUERY.test(` ${norm(query)} `);
  // the search already checked the aurora zone, so the model can say so from a fact instead of guessing
  const sheets = hotels
    .slice(0, 6)
    .map((h) => goodFacts(h, plainWhy[h.id]) + (aurora && typeof h.lat === 'number' && Math.abs(h.lat) >= 42 ? `\nLatitude: ${Math.abs(h.lat).toFixed(0)} degrees ${h.lat > 0 ? 'north' : 'south'}, in the ${h.lat > 0 ? 'northern' : 'southern'} lights zone` : ''))
    .join('\n---\n');
  const raw = await generate(
    RULES('Say only good things about what was asked. Never mention anything missing, closed, poor or expensive. Reply with JSON only: an array of {"id": "<hotel id>", "why": "<one sentence, max 20 words>"} for each hotel, in the same order.'),
    `Request: ${query.slice(0, 300)}\nSay why each hotel fits the request, using only its facts.\n\n${sheets}`,
    420,
    0.2
  );
  const arr = parseJson<{ id: string; why: string }[]>(raw) || [];
  const out: Record<string, string> = {};
  for (const x of arr) {
    const h = x?.id ? hotels.find((y) => y.id === x.id) : undefined;
    if (!h || !x?.why) continue;
    const why = String(x.why).slice(0, 200);
    // a line that names a feature the hotel's own facts never mention is made up ("a private beach with snorkeling" in
    // Styria, "northern lights" in Zermatt): leave it out rather than show it
    const facts = norm(`${factSheet(h)} ${h.verdict} ${h.standout} ${h.watchOut} ${JSON.stringify({ ...(h.keyFacts || {}), beachOrReef: beachFact(h) })}`);
    const lights = typeof h.lat === 'number' && Math.abs(h.lat) >= AURORA_LAT;
    const invented = CLAIM_WORDS.some(([said, needs]) => said.test(norm(why)) && !(needs === 'aurora' ? lights : needs.test(facts)));
    if (!invented && lineFits(why, h, askWant, askExtra(h))) out[h.id] = why;
  }
  return out;
}

// ---------- Rate Scout: checks live prices across several dates, then explains the cheapest ----------

/**
 * One stay Rate Scout checked. `total` is the best price found for it (in `currency`): the standard live rate or the
 * WhataHotel! VIP perks rate, whichever is lower. `std` and `perks` keep both so the card can show the difference.
 */
export type ScoutWindow = {
  checkIn: string;
  checkOut: string;
  total: number;
  perNight: number;
  currency: string;
  std?: number;
  perks?: { total: number | null; rate: import('./perksRates').PerksRate };
};

const iso = (d: Date) => d.toISOString().slice(0, 10);

/** Candidate stays of `nights` nights starting each week from `from`, at most `count` of them. */
export function scoutWindows(from: Date, nights: number, count = 6, weekday?: number): { checkIn: string; checkOut: string }[] {
  const out: { checkIn: string; checkOut: string }[] = [];
  const d = new Date(Date.UTC(from.getUTCFullYear(), from.getUTCMonth(), from.getUTCDate()));
  if (weekday != null) for (let i = 0; i < 6 && d.getUTCDay() !== weekday; i++) d.setUTCDate(d.getUTCDate() + 1);
  for (let i = 0; i < count; i++) {
    const a = new Date(d);
    a.setUTCDate(a.getUTCDate() + i * 7);
    const b = new Date(a);
    b.setUTCDate(b.getUTCDate() + nights);
    out.push({ checkIn: iso(a), checkOut: iso(b) });
  }
  return out;
}

/** N73 best-value week: 8 start dates every 3 weeks across the next ~6 months (one lookup each). */
export function seasonWindows(from: Date, nights: number, count = 8): { checkIn: string; checkOut: string }[] {
  const out: { checkIn: string; checkOut: string }[] = [];
  for (let i = 0; i < count; i++) {
    const a = new Date(Date.UTC(from.getUTCFullYear(), from.getUTCMonth(), from.getUTCDate() + i * 21));
    const b = new Date(a);
    b.setUTCDate(b.getUTCDate() + nights);
    out.push({ checkIn: iso(a), checkOut: iso(b) });
  }
  return out;
}

/**
 * Looks up the live price for each window (the app's existing free rate lookup, max 8 calls), returns the real
 * prices sorted cheapest first. The AI only writes the sentence around them, when available.
 */
export async function rateScout(
  h: Hotel,
  windows: { checkIn: string; checkOut: string }[],
  currency: string,
  adults = 2,
  bestMonths?: { months: number[]; label: string }
): Promise<{ results: ScoutWindow[]; summary?: string }> {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { fetchLiveStopRate } = require('./tripExport') as typeof import('./tripExport');
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const P = require('./perksRates') as typeof import('./perksRates');
  const perksId = P.perksIdFor(h.id);
  if (!h.nuiteeHotelId && !perksId) return { results: [] };
  let fx = perksId ? await P.loadAllFx() : {};
  if (perksId && !fx[currency]) fx = await P.loadAllFx(); // one retry when the rates didn't load
  const city = [h.location, h.country].filter(Boolean).join(', ');
  const results: ScoutWindow[] = [];
  // both price sources for every stay (standard live rate + VIP perks rate), so the best price is never missed
  for (const w of windows.slice(0, 8)) {
    const nights = Math.max(1, Math.round((Date.parse(w.checkOut) - Date.parse(w.checkIn)) / 86400000));
    const [std, pr] = await Promise.all([
      h.nuiteeHotelId ? fetchLiveStopRate(h.nuiteeHotelId, w.checkIn, w.checkOut, currency as any, adults).catch(() => null) : Promise.resolve(null),
      perksId ? P.fetchPerksRate(perksId, h.name, city, { checkin: w.checkIn, checkout: w.checkOut, adults }).catch(() => null) : Promise.resolve(null),
    ]);
    const stdTotal = std?.total || undefined;
    const pTotal = pr ? P.convert(pr.total, pr.currency, currency, fx) : null;
    const perks = pr ? { total: pTotal != null ? Math.round(pTotal) : null, rate: pr } : undefined;
    let total: number | undefined = stdTotal;
    if (pTotal != null && (total == null || pTotal < total)) total = Math.round(pTotal);
    if (total != null) results.push({ ...w, total, perNight: Math.round(total / nights), currency, std: stdTotal, perks });
    // no exchange rate for the hotel's currency: skip the stay rather than show it in baht or yen
  }
  results.sort((a, b) => (a.currency === b.currency ? a.total - b.total : a.currency === currency ? -1 : 1));
  let summary: string | undefined;
  if (results.length >= 2 && (await aiStatus()).available) {
    const inBest = (d: string) => Boolean(bestMonths?.months.includes(+d.slice(5, 7)));
    const rows = results
      .map((r) => {
        const parts = [`${r.checkIn} to ${r.checkOut}: best ${r.currency} ${r.total} total`];
        if (r.std) parts.push(`standard rate ${r.currency} ${r.std}`);
        if (r.perks?.total != null) parts.push(`VIP perks rate ${r.currency} ${r.perks.total} (includes ${P.cleanPerks(r.perks.rate.perks) || 'perks'})`);
        if (bestMonths) parts.push(inBest(r.checkIn) ? 'in the best months to visit' : 'outside the best months');
        return parts.join(' · ');
      })
      .join('\n');
    summary = await generate(
      RULES('Two sentences at most. Mention the cheapest dates and how much they save against the most expensive, using the figures exactly. If a VIP perks rate is cheaper or only a little more expensive than the standard rate, recommend booking with VIP perks and name what they include. If some dates are in the best months to visit, name the cheapest of those as the best value.'),
      `Live prices just checked for ${h.name}${bestMonths ? ` (best months to visit: ${bestMonths.label})` : ''}:\n${rows}`,
      180,
      0.2
    ).catch(() => undefined);
  }
  return { results, summary };
}

// ---------- Booking import: the AI reads a confirmation the normal reader couldn't (N71) ----------

/**
 * Pulls hotel stays out of a booking email or screenshot text. Every field is checked against the text itself:
 * dates must be dates written in the email, the booking reference must appear in it, and the hotel must be named in
 * it (matched to a StayOdds hotel when possible). Anything that doesn't check out is dropped, so nothing is made up.
 */
export async function aiReadBookingStays(text: string, hotels: Hotel[], source: string) {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const bi = require('./bookingImport') as typeof import('./bookingImport');
  const raw = await generate(
    [
      'Extract hotel stays from a booking confirmation. Reply with JSON only: an array of',
      '{"hotel": "<hotel name exactly as written>", "checkIn": "YYYY-MM-DD", "checkOut": "YYYY-MM-DD", "bookingRef": "<as written or empty>"}.',
      'Only include stays the text clearly states. If there are none, reply [].',
    ].join(' '),
    text.slice(0, 5000),
    300,
    0
  );
  const arr = parseJson<{ hotel?: string; checkIn?: string; checkOut?: string; bookingRef?: string }[]>(raw) || [];
  const written = new Set(bi.findDates(text).map((d) => d.iso));
  const lower = norm(text);
  const out: import('./bookingImport').ImportedStay[] = [];
  for (const x of Array.isArray(arr) ? arr.slice(0, 6) : []) {
    const name = String(x?.hotel || '').trim();
    if (!name || !lower.includes(norm(name).slice(0, 12))) continue;
    const checkIn = x.checkIn && written.has(x.checkIn) ? x.checkIn : undefined;
    const checkOut = x.checkOut && written.has(x.checkOut) && (!checkIn || x.checkOut > checkIn) ? x.checkOut : undefined;
    if (!checkIn) continue;
    const ref = x.bookingRef && text.includes(x.bookingRef) ? x.bookingRef : undefined;
    const hotel = bi.matchHotel(name, hotels);
    const nights = checkIn && checkOut ? Math.round((Date.parse(checkOut) - Date.parse(checkIn)) / 86400000) : undefined;
    out.push({ kind: 'stay', hotelName: hotel?.name || name, hotelId: hotel?.id, checkIn, checkOut, nights, bookingRef: ref, source });
  }
  return out;
}

/**
 * Flights from an email the plain reader could not make out (Oliver, 31 Dec 2026: "read the email in context"). The model only
 * points: the flight number, both places, the date and the times must all be written in the email, or it is dropped.
 */
export async function aiReadBookingFlights(text: string, source: string) {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const bi = require('./bookingImport') as typeof import('./bookingImport');
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { airportsWritten } = require('./bookingAirports') as typeof import('./bookingAirports');
  const raw = await generate(
    [
      'Find the flights the passenger has booked in this email. Reply with JSON only: an array of',
      '{"flight": "<flight number as written>", "from": "<departure city or airport as written>", "to": "<arrival city or airport as written>", "date": "YYYY-MM-DD", "departs": "HH:MM", "arrives": "HH:MM"}.',
      'Use only what the email states, leave a field empty when it does not say. Ignore adverts, prices and addresses. If there are none, reply [].',
    ].join(' '),
    text.slice(0, 5000),
    300,
    0
  );
  const arr = parseJson<{ flight?: string; from?: string; to?: string; date?: string; departs?: string; arrives?: string }[]>(raw) || [];
  const days = new Set(bi.findDates(text).map((d) => d.iso));
  const times = new Set(bi.findTimes(text).map((x) => x.hhmm));
  const lower = norm(text);
  const place = (x?: string) => { const v = String(x || '').trim(); return v && lower.includes(norm(v)) ? airportsWritten(v)[0]?.code : undefined; };
  const out: import('./bookingImport').ImportedLeg[] = [];
  for (const x of Array.isArray(arr) ? arr.slice(0, 6) : []) {
    const m = /^([A-Z][A-Z0-9]|[A-Z0-9][A-Z])\s?-?(\d{1,4})$/.exec(String(x?.flight || '').trim().toUpperCase());
    const fromCode = place(x?.from), toCode = place(x?.to);
    if (!m || !new RegExp(`${m[1]}\\s?-?0*${Number(m[2])}(?!\\d)`, 'i').test(text) || fromCode === toCode) continue;
    const date = x.date && days.has(x.date) ? x.date : undefined;
    const departTime = x.departs && times.has(x.departs) ? x.departs : undefined;
    const arriveTime = x.arrives && times.has(x.arrives) ? x.arrives : undefined;
    if (!date) continue;
    out.push({ kind: 'transport', mode: 'flight', code: `${m[1]} ${m[2]}`, fromCode, toCode, date, departTime, arriveTime, duration: bi.flightDuration(date, departTime, arriveTime, fromCode, toCode), source });
  }
  return out;
}

// ---------- Price-drop alerts written on the phone (N72) ----------

/** One friendly sentence for a price-drop alert, from the real old and new prices. Falls back to the plain text. */
export async function priceDropLine(hotelName: string, oldPrice: string, newPrice: string, dates: string, fallback: string): Promise<string> {
  try {
    if (!(await aiStatus()).available) return fallback;
    const line = await generate(
      RULES('One sentence, at most 22 words, for a phone notification. Use the prices and dates exactly as given.'),
      `The price for ${hotelName} for ${dates} has dropped from ${oldPrice} to ${newPrice}.`,
      80,
      0.4
    );
    const digits = (x: string) => x.replace(/[^0-9]/g, '');
    return line && line.length < 180 && digits(line).includes(digits(newPrice)) && digits(line).includes(digits(oldPrice)) ? line : fallback;
  } catch {
    return fallback;
  }
}

// ---------- "Why this score?" on the hotel page ----------

/** Every number in a text, without thousands marks (any language's) or a trailing ".0" ("1,924" and "1.924" → "1924", "4.0" → "4"). */
const numbersIn = (s: string) => (s.replace(/(\d)[.\u00a0\u202f](?=\d{3}(?!\d))/g, '$1').match(/\d[\d,]*(?:\.\d+)?/g) || []).map((x) => x.replace(/,/g, '').replace(/\.0+$/, ''));

/**
 * Three short lines on why a hotel's StayOdds score is what it is: what it is built from, what stops it going higher
 * and what stops it going lower. `scoreFacts` holds the figures behind the score and a plain version of the three lines
 * (components/WhyThisScore.tsx builds both from computeStayOdds). The model only rewords them: any number in its answer
 * that isn't in the facts, or anything other than three lines, returns null and the screen keeps the plain version.
 */
export async function whyThisScoreAI(h: Hotel, scoreFacts: string): Promise<string[] | null> {
  try {
    if (!(await aiStatus()).available) return null;
    const facts = `SCORE FACTS\n${scoreFacts}\n\nHOTEL FACTS\n${await factSheetFull(h)}`;
    const out = await Promise.race([
      generate(
        RULES(
          'Write exactly three lines numbered "1.", "2." and "3.", each one short plain sentence of at most 26 words. ' +
            'Line 1: what the StayOdds score is built from. Line 2: what stops it scoring higher. Line 3: what stops it scoring lower. ' +
            'Quote figures exactly as given in the facts and never work out a new number. No dashes, no headings, nothing else.'
        ),
        `Explain this hotel's StayOdds score to a traveller, rewording the plain version in the score facts.\n\n${facts}`,
        240,
        0.2
      ),
      new Promise<string>((_, rej) => setTimeout(() => rej(new Error('timeout')), 20000)),
    ]);
    const raw = String(out || '').split(/\n+/).map((l) => l.trim()).filter(Boolean);
    const numbered = raw.filter((l) => /^(?:line\s*)?[123][.):]/i.test(l));
    const lines = (numbered.length === 3 ? numbered : raw)
      .map((l) =>
        l
          .replace(/^(?:line\s*)?[123][.):]\s*/i, '')
          .replace(/^[•*-]\s*/, '')
          .replace(/\*\*/g, '')
          .replace(/\s*[—–]\s*/g, ', ')
          .trim()
      )
      .filter(Boolean);
    if (lines.length !== 3 || lines.some((l) => l.length > 240)) return null;
    const known = new Set(numbersIn(facts));
    if (lines.some((l) => numbersIn(l).some((x) => !known.has(x)))) return null;
    // each line keeps a figure of the plain line it rewords: "The score is not lowered by the lack of a critic score" said nothing (1 Jan 2027)
    const plain = scoreFacts.split('\n').filter((l) => /^[123]\. /.test(l)).slice(-3).map((l) => numbersIn(l.slice(3)));
    if (lines.some((l, i) => plain[i]?.length && !numbersIn(l).some((x) => plain[i].includes(x)))) return null;
    return lines;
  } catch {
    return null;
  }
}
