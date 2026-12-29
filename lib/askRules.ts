/**
 * The rules behind Ask StayOdds, with nothing from React Native so node can test them.
 *
 * Oliver, 28 Dec 2026: "Luxury hotel in Tokyo with a great bar" put a Mercure first ("luxury" was thrown away, and its only
 * mention of a bar was that the bar is expensive) and listed a hotel whose own notes say "No lounge/bar", with that line as
 * the reason. So: a word for class is a real requirement; a feature counts only when something GOOD or plain is said about
 * it; a remark that it is missing or poor counts against the hotel; and the reason shown is always a good one about what was
 * asked. Fewer hotels beat wrong ones.
 */
import type { Hotel } from './types';

/** lower case, no accents, straight quotes */
export const plain = (s?: string | null) =>
  (s || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[\u2018\u2019]/g, "'");

/** whole words in plain() text */
const w = (src: string) => new RegExp(`(?:^|[^a-z0-9])(?:${src})(?![a-z0-9])`);

// ---------- features ----------

export type Feature = {
  id: string;
  /** what the request says, plain() text; `x` is for scripts plain() cannot help with, tested on the raw request */
  q: RegExp;
  x?: RegExp;
  /** what a hotel's write-up says, plain() text */
  e: RegExp;
  /** English label for "Guests love: ..." (translated by the caller) */
  label: string;
  /** another feature this one already covers ("rooftop bar" covers "bar" and "rooftop") */
  covers?: string[];
  /** asked for, it lifts and explains a hotel but is not required: few write-ups use the word */
  soft?: boolean;
};

const F = (id: string, label: string, q: string, e: string, more: Partial<Feature> = {}): Feature => ({ id, label, q: w(q), e: w(e), ...more });
const POOLS = '(?:swimming )?pools?';
/** a real bar: never a minibar, a chocolate bar, a snack bar or a bar of soap */
const BARS = '(?:cocktail |whisky |whiskey |wine |lobby |hotel |piano |sky ?|beach ?|pool ?|jazz |rooftop |champagne |gin |sushi )?(?<!snack |mini |mini-|chocolate |breakfast |grab |juice |pizza |salad |soap )bars?(?! of | soap)|cocktails?|speakeas(?:y|ies)|mixolog\\w+';

/** Order matters: the ids' places are the letters used in assets/data/ask-facts.json, so add new ones at the end. */
export const FEATURES: Feature[] = [
  F('bar', 'Bar', 'bars?|cocktails?|bares|barra?s? de copas|wine bar|speakeasy', BARS, { x: /バー(?!ベキュー)|酒吧|칵테일/ }),
  F('rooftopbar', 'Rooftop bar', 'roof ?-?top (?:cocktail )?(?:bars?|lounges?|drinks|cocktails)|(?:bars?|cocktails|drinks) (?:on|with) (?:a |the |its )?(?:roof ?-?top|roof)|sky ?bars?', 'roof ?-?top (?:[a-z]+ ){0,2}(?:bars?|lounges?)|bars? (?:on|at) the (?:roof ?-?top|roof|top)|sky ?(?:bars?|lounges?)', { covers: ['bar', 'rooftop'] }),
  F('rooftop', 'Rooftop', 'roof ?-?tops?|roof terrace', 'roof ?-?tops?|roof terrace|sky ?bars?'),
  F('pool', 'Pool', `${POOLS}|swim|swimming|piscinas?|piscines?|piscine|kolam renang|\\w*schwimmbad`, POOLS, { x: /プール|泳池|수영장|مسبح|استخر/ }),
  F('infinitypool', 'Infinity pool', 'infinity pools?|infinity-edge pools?', 'infinity[- ](?:edge )?(?:[a-z]+ )?pools?', { covers: ['pool'] }),
  F('rooftoppool', 'Rooftop pool', 'roof ?-?top (?:swimming |infinity )?pools?|pools? on (?:the |a )?roof(?:top)?', 'roof ?-?top (?:[a-z]+ ){0,2}pools?|pools? (?:on|at) the (?:roof|top)\\w*|sky ?pool', { covers: ['pool', 'rooftop', 'infinitypool'] }),
  F('privatepool', 'Private pool', 'private (?:swimming |plunge |infinity )?pools?|plunge pools?|(?:own|my own) pool|pool villas?', '(?:private|own|plunge) (?:[a-z]+ )?pools?|pool villas?', { covers: ['pool'] }),
  F('indoorpool', 'Indoor pool', 'indoor (?:swimming )?pools?', 'indoor (?:[a-z&]+ ){0,2}pools?', { covers: ['pool'] }),
  F('heatedpool', 'Heated pool', 'heated (?:swimming |outdoor |indoor )?pools?', 'heated (?:[a-z]+ ){0,2}pools?', { covers: ['pool'] }),
  F('spa', 'Spa', 'spas?|massages?|thermes|hammam|wellness\\w*|therme', 'spas?|massages?|hammam|wellness|thermal|hydrotherapy|treatments?', { x: /スパ|水疗|스파|سبا|اسپا/ }),
  F('gym', 'Gym', 'gyms?|fitness\\w*|workout|gimnasio|palestra', 'gyms?|fitness(?: cent(?:re|er)| room)?', { x: /ジム|健身|헬스/ }),
  F('food', 'Restaurants', 'restaurants?|food|foodie|foodies|dining|gastronom\\w*|cuisine|michelin.starred|fine dining|restaurantes?|ristorant[ei]', 'restaurants?|food|dining|dinners?|cuisine|gastronom\\w*|chefs?|omakase', { x: /レストラン|餐厅|美食|레스토랑/ }),
  F('breakfast', 'Breakfast', 'breakfasts?|desayuno|petit.dejeuner|fruhstuck|colazione', 'breakfasts?', { x: /朝食|早餐|조식/ }),
  F('view', 'Views', 'views?|sea ?views?|ocean ?views?|overlooking|vistas?|panorama\\w*|aussicht', 'views?|panoram\\w+|vistas?|overlooking', { x: /眺め|景观|전망/ }),
  F('family', 'Families', 'famil(?:y|ies)|kids?(?!-free)|child(?:ren)?|toddlers?|babies|baby|familias?|famill?es?|famiglie|keluarga|familien\\w*|kinder\\w*', "famil(?:y|ies)|kids?(?:'s|')?|child(?:ren)?(?:'s|')?|toddlers?|water ?park|multi-?gen\\w*", { x: /家族|子連れ|亲子|家庭|가족|عائل|خانواد/ }),
  F('kidsclub', 'Kids club', "kids?'? ?clubs?|child(?:ren)?'?s? clubs?", "kids?'?s?'? ?clubs?|child(?:ren)?'?s?'? clubs?", { covers: ['family'] }),
  F('adultsonly', 'Adults only', 'adults?[- ]only|adult only|(?:no|without|free of) (?:any )?(?:kids|children|child)|(?:kid|child)(?:ren)?[- ]?free|no-children|solo adultos|nur (?:fur )?erwachsene', 'adults?[- ]only|no children|(?:16|18)\\+', { x: /大人限定|仅限成人|성인 전용/, covers: ['family'] }),
  F('onsen', 'Hot spring', 'onsens?|hot springs?|thermal baths?', 'onsens?|hot springs?|thermal (?:baths?|springs?|pools?)', { x: /温泉|온천/ }),
  F('sauna', 'Sauna', 'saunas?|steam rooms?', 'saunas?|steam rooms?'),
  F('golf', 'Golf', 'golf(?:ing|ers?)?', 'golf'),
  F('tennis', 'Tennis', 'tennis|padel', 'tennis|padel'),
  F('diving', 'Diving and snorkelling', 'div(?:e|ing|ers?)|scuba|snorkel\\w*|reefs?', 'div(?:e|ing)|scuba|snorkel\\w*|reefs?'),
  F('overwater', 'Overwater villas', 'over ?-?water|water (?:villas?|bungalows?)', 'over ?-?water|water (?:villas?|bungalows?)', { x: /水上/, covers: ['villa'] }),
  F('safari', 'Safari', 'safaris?|game drives?|big five', 'safaris?|game (?:drives?|reserve|viewing)|wildlife|big five|bush'),
  F('wine', 'Wine', 'wine(?:s|ry|ries)?|vineyards?|winer(?:y|ies)', 'wine(?:ry|ries| estate| tasting| cellar)|vineyards?|wines?'),
  F('castle', 'Castle or palace', 'castles?|chateaux?|palaces?', 'castles?|chateaux?|castello|schloss|palaces?|palazzo|palacio|fort(?:ress)?'),
  F('chalet', 'Chalet', 'chalets?|\\w*chalet', 'chalets?|alm|lodge'),
  F('villa', 'Villas', 'villas?', 'villas?|residences?'),
  F('garden', 'Gardens', 'gardens?|jardin(?:es)?|giardin[oi]', 'gardens?|grounds'),
  F('lake', 'Lake', 'lakes?|lakesides?|lakefront', 'lakes?|lakesides?|lakefront|lago|lac'),
  F('allinclusive', 'All-inclusive', 'all[- ]inclusive|todo incluido|tudo incluido|tout compris|tout inclus', 'all[- ]inclusive'),
  F('casino', 'Casino', 'casinos?', 'casinos?'),
  F('pets', 'Dogs welcome', '(?:dog|pet)s?(?:[- ]friendly)?|dogs? allowed', '(?:dog|pet)s?(?:[- ]friendly)?'),
  F('service', 'Service', 'service|butlers?', 'service|staff|butlers?|hospitality'),
  // moods: they lift and explain, never empty the list
  F('quiet', 'Peace and quiet', 'quiet|peaceful|secluded|tranquil|calm|relaxing|tranquilo|ruhig\\w*|tranquill[oi]|calme', 'quiet\\w*|peace\\w*|seclu\\w+|tranquil\\w*|calm\\w*|serene|serenity|hushed|private island', { x: /静か|安静|조용/, soft: true }),
  F('romantic', 'Romance', 'romantic|romance|honeymoon\\w*|couples?|anniversary|romantico|romantique|romantisch\\w*', 'romantic|romance|honeymoon\\w*|couples?|intimate', { x: /ロマン|浪漫|蜜月|로맨틱/, soft: true }),
  F('design', 'Design', 'design|stylish|modern|contemporary|architecture', 'design\\w*|stylish|architect\\w*|decor|interiors?|beautifully (?:done|decorated)', { soft: true }),
  F('historic', 'History', 'historic(?:al)?|heritage|old world|history|classic', 'histor\\w+|heritage|centur(?:y|ies)|grande dame|landmark', { soft: true }),
];
export const featureById = new Map(FEATURES.map((f) => [f.id, f]));

// ---------- what a piece of text says about a feature ----------

/** set phrases with a negative word in them that are praise */
const PRAISE_IDIOMS = /(?:rais|sett?)(?:es?|ed|ing|s)? the bar|by far|so far|not to be missed|(?:do not|don't|never|not to) miss|(?:must|should)(?: not|n't) (?:be )?miss(?:ed)?|(?:can't|cannot|couldn't|could not) (?:be )?(?:fault\w*|beat\w*|recommend|praise|ask|wait)|no (?:complaints?|issues?|problems?|faults?|notes)|not only|nothing (?:but|beats|bad|negative)|worth (?:every|the) (?:penny|price|cent)\w*|small (?:touches|details|gestures)|without (?:doubt|question|fail)|never (?:disappoint\w*|too)/g;
/** anything poor, missing or conditional: a clause with one of these is never praise and never a reason to show */
const NEG = w(
  "overpriced|over-?rated|expensive|pricey|costly|(?:high|higher|steep|crazy|inflated)(?: [a-z-]+){0,2} (?:prices?|pricing|costs?|fees?)|prices?|pricing|mediocre|poor(?:ly)?|disappoint\\w*|bad(?:ly)?|worst|worse|terrible|horrible|awful|dirty|dated|outdated|tired|worn|aging|ageing|small|smaller|tiny|cramped|crowded|overcrowded|busy|nois[ey]|noisy|loud|slow|limited|lack(?:s|ed|ing)?|unfriendly|rude|cold|broken|average|inconsistent\\w*|complain\\w*|complaints?|issues?|problems?|fees?|charged?|charges|extra cost|no|not|without|none|never|isn't|wasn't|aren't|weren't|don't|doesn't|didn't|won't|can't|cannot|couldn't|wouldn't|hasn't|haven't|unfortunately|however|although|though|despite|except|could|should|would|wish|needs?|needed|improv\\w*|renovat\\w*|refurb\\w*|construction|closed|closes|closure|unavailable|missing|difficult|far|concerns?|criticis\\w*|criticiz\\w*|criticised|odd|unpleasant|smell\\w*|weak|lukewarm|too|only|less|lowest|bottom|gone|nearby|next door|unswimmable|book ahead|surge\\w*|wait(?:ing|s)?|queues?|staff shortage|understaffed|kein\\w*|sin|sem|senza|pas de"
);
const PRAISE = w(
  "great|good|excellent|exceptional|amazing|fantastic|incredible|wonderful|superb|outstanding|stunning|beautiful\\w*|gorgeous|best|lovely|delicious|perfect\\w*|favou?rites?|fabulous|brilliant|awesome|spectacular|breathtaking|world[- ]class|iconic|famed|famous|legendary|award[- ]winning|loved?|enjoy\\w*|impressive|magnificent|sensational|sublime|special|vibrant|friendly|top|nice|huge|large|dramatic|luxur\\w+|celebrated|must|heated|excelente|tolle?r?s?|superbe?|bellissim\\w+"
);
/** the clause with set phrases of praise taken out, so their "not" and "never" do not count */
const calm = (c: string) => c.replace(PRAISE_IDIOMS, ' ');

export function clauses(text?: string | null): string[] {
  return String(text || '')
    // a real sentence end: not "No. 69", "St. Regis" or "4.4 from"
    .replace(/([a-z0-9)"'”’]{3,}[.!?])\s+(?=[A-Z0-9"“‘])/g, '$1\n')
    .split(/[\n•;|]|\s[—–]\s|,?\s+(?:but|however|although|though|except)\s+/i)
    .map((x) => x.replace(/\s+/g, ' ').trim())
    .filter((x) => x.length > 2);
}

export type Says = 'praised' | 'has' | 'bad' | 'missing' | null;

/** "No lounge/bar", "lacks a pool", "the pool was closed": the feature is not there to enjoy. `c` is plain() text. */
function saysMissing(c: string, f: Feature): boolean {
  const src = f.e.source;
  // "lack of roomier bar", "needs a bigger pool": there is one, and it could be better. That is a complaint, not a hotel
  // without it (The Emory was the answer to "hotel in London without a bar")
  if (new RegExp(`(?:^|[^a-z])(?:bigger|larger|better|nicer|wider|warmer|cooler|quieter|cheaper|more|[a-z]{3,}ier)(?:[^a-z0-9]+[a-z']+){0,2}?${src}`).test(c)) return false;
  // up to four words may stand between ("no lounge/bar", "no heated outdoor pool")
  if (new RegExp(`(?:^|[^a-z])(?:no|without|lacks?|lacking|lack of|missing|absence of|(?:not|n't) (?:have|offer|got)(?: an?| any)?|there(?:'s| is| are|'re) no(?:t an?)?|isn't an?|wish (?:there was|there were|it had|they had)(?: an?)?|(?:needs?|could use|would like|would have liked) an?|kein\\w*|senza|pas de)(?:[^a-z0-9]+[a-z']+){0,3}?${src}`).test(c)) return true;
  return new RegExp(`${src}(?:[^a-z0-9]+[a-z']+){0,4}?[^a-z0-9]+(?:closed|unavailable|missing|out of (?:order|service|use)|not (?:available|open|working|on site)|under (?:renovation|construction|maintenance))`).test(c);
}

/**
 * What one clause says about a feature. `bad` marks text from a complaints field ("Know before you book", what guests
 * disliked), where a plain mention is a complaint, never a sign of a good one.
 */
export function clauseSays(clause: string, f: Feature, bad = false): Says {
  const c = calm(plain(clause));
  if (!f.e.test(c)) return null;
  // "adults only" and "no children" are what was asked for, not a complaint
  if (f.id === 'adultsonly') return 'praised';
  if (saysMissing(c, f)) return 'missing';
  if (NEG.test(c)) return bad ? 'bad' : null;
  if (bad) return null;
  return PRAISE.test(c) ? 'praised' : 'has';
}

// ---------- the hotel's bundled facts (assets/data/ask-facts.json, made by scripts/ask-facts.mjs) ----------

export type AskFacts = {
  /** what a night usually costs, in pounds */
  price?: number;
  /** features guests mention gladly in their own reviews: 1 mentioned, 2 praised or mentioned more than once */
  likes: Record<string, number>;
  /** features guests complain about or miss */
  gripes: Record<string, number>;
};
const A = 'a'.charCodeAt(0);
const letter = (i: number) => (i < 26 ? String.fromCharCode(A + i) : String.fromCharCode(0xe0 + i - 26));

/** "250|aB|c": price, liked (capital = praised), disliked */
export function packFacts(f: AskFacts): string {
  const put = (m: Record<string, number>) =>
    FEATURES.map((x, i) => (m[x.id] ? (m[x.id] > 1 ? letter(i).toUpperCase() : letter(i)) : '')).join('');
  return `${f.price ? Math.round(f.price) : ''}|${put(f.likes)}|${put(f.gripes)}`.replace(/\|+$/, '');
}
export function unpackFacts(s?: string): AskFacts {
  const [p, a, b] = (s || '').split('|');
  const get = (t?: string) => {
    const m: Record<string, number> = {};
    if (t) FEATURES.forEach((x, i) => (t.includes(letter(i).toUpperCase()) ? (m[x.id] = 2) : t.includes(letter(i)) ? (m[x.id] = 1) : null));
    return m;
  };
  return { price: p ? Number(p) : undefined, likes: get(a), gripes: get(b) };
}

/** Guests' own words into likes and gripes; used only by the script that makes the file. */
export function factsFromQuotes(quotes: { score?: number; headline?: string; liked?: string; disliked?: string; travellerType?: string }[], price?: number): AskFacts {
  const likes: Record<string, number> = {};
  const gripes: Record<string, number> = {};
  for (const q of quotes) {
    const happy = Number(q.score ?? 0) >= 7;
    for (const f of FEATURES) {
      let best = 0;
      let bad = 0;
      const read = (text: string | undefined, neg: boolean) => {
        for (const c of clauses(text)) {
          const s = clauseSays(c, f, neg);
          if (s === 'praised' && happy) best = 2;
          else if (s === 'has' && happy) best = Math.max(best, 1);
          else if (s === 'bad' || s === 'missing') bad = 1;
        }
      };
      read(q.headline, !happy);
      read(q.liked, false);
      read(q.disliked, true);
      if (f.id === 'family' && Number(q.score ?? 0) >= 9 && /famil/i.test(q.travellerType || '')) best = Math.max(best, 1);
      if (best) likes[f.id] = Math.min(2, (likes[f.id] || 0) + best);
      if (bad) gripes[f.id] = Math.min(2, (gripes[f.id] || 0) + 1);
    }
  }
  return { price, likes, gripes };
}

// ---------- evidence for one feature at one hotel ----------

export type Evidence = {
  /** 0 none, 1 it has it, 2 well liked, 3 what the hotel is known for */
  good: number;
  bad: number;
  missing: boolean;
  /** the hotel's own positive words about it, ready to show */
  words?: string;
};
/** "an adults-only pool", "family and adults-only wings", "no adults-only pool": one part of a hotel that takes children */
export const wholeHotelOnly = (v?: string) =>
  String(v || '')
    .replace(/no (?:children|kids)['’]?s? ?(?=club|pool|menu|activit|facilit|play)/gi, '')
    .replace(/(?:family (?:and|&) |neighbou?ring |no |tier |transitioning to |including an |with an |choose an |into an |ambassador, )adults?[-\s]?only(?: \(\d+\+\))?/gi, '')
    .replace(/adults?[-\s]?only (?:[A-Za-z]+ ){0,2}(?:pools?|wings?|zone|section|area|floor|beach|manor|tower|lounge)\b/gi, '')
    .replace(/no children under \d+ in the [a-z ]*rooms/gi, '');

export type AskExtra = { adultsOnly?: boolean; family?: boolean; facts: AskFacts };

const tidyClause = (c: string) => {
  const x = c.replace(/^[\s"'“”,.:-]+|[\s"'“”,.:;-]+$/g, '').replace(/\s*[—–]\s*/g, ', ').trim();
  return x.charAt(0).toUpperCase() + x.slice(1);
};
/** a line about the reviewer or a score, not about the hotel */
const NOT_A_REASON = /loyal .*member|regular visitor|frequent (?:guest|visitor)|\bscore:|google rating|tripadvisor rating|mentioned by|^video:|noted$/i;
export const showable = (c: string) => c.length >= 12 && c.length <= 150 && c.split(',').length <= 4 && !NOT_A_REASON.test(c) && !NEG.test(calm(plain(c)));

/** pools and beaches also come as set lines from the booking feed */
function listed(h: Hotel, id: string): boolean {
  const p = plain(h.keyFacts?.poolHeating);
  const b = plain(h.keyFacts?.beachOrReef);
  const n = plain(h.name);
  switch (id) {
    case 'pool': return /pool/.test(p) && !/no pool/.test(p);
    case 'infinitypool': return /infinity/.test(p);
    case 'privatepool': return /private|plunge/.test(p);
    case 'indoorpool': return /indoor/.test(p);
    case 'heatedpool': return /heated pool confirmed/.test(p);
    case 'spa': return /spa &|spa and|full-service spa/.test(p) || w('spa').test(n);
    case 'golf': return /golf/.test(b) || w('golf').test(n);
    case 'diving': return /snorkel|diving|reef/.test(b);
    case 'casino': case 'castle': case 'chalet': case 'villa': case 'overwater': case 'safari': case 'lake': case 'allinclusive':
      return featureById.get(id)!.e.test(n) || (id === 'allinclusive' && /all.inclusive/i.test(h.priceRange || ''));
    default: return false;
  }
}

export function evidence(h: Hotel, f: Feature, x: AskExtra): Evidence {
  const out: Evidence = { good: 0, bad: 0, missing: false };
  if (f.id === 'adultsonly') return { good: x.adultsOnly ? 3 : 0, bad: 0, missing: false };
  if ((f.id === 'family' || f.id === 'kidsclub') && x.adultsOnly) return { good: 0, bad: 0, missing: true };
  if (listed(h, f.id)) out.good = 1;
  if (f.id === 'family' && x.family) out.good = 2;
  let rank = 0;
  const read = (text: string | undefined | null, own: number, bad = false) => {
    for (const c of clauses(text)) {
      const s = clauseSays(c, f, bad);
      if (s === 'missing') out.missing = true;
      else if (s === 'bad') out.bad += 1;
      else if (s) {
        // "Loyal Marriott member • Regular visitor of bars" is about the guest, not the hotel's bar
        if (NOT_A_REASON.test(c)) continue;
        const v = (s === 'praised' ? 2 : 1) + (own > 1 ? 1 : 0);
        out.good = Math.max(out.good, Math.min(3, v));
        const r = own * 10 + (s === 'praised' ? 5 : 0);
        if (r > rank && showable(c)) {
          rank = r;
          out.words = tidyClause(c);
        }
      }
    }
  };
  read(h.verdict, 2);
  read(h.standout, 2);
  for (const e of h.editorialRatings || []) read(e?.takeaway, 1);
  // a video's title says what the film is called, not what the hotel is like
  for (const y of h.youtubeReviews || []) if (!/^video:/i.test(y?.takeaway || '')) read(y?.takeaway, 1);
  read(h.watchOut, 1, true);
  for (const r of h.redFlags || []) read(r, 1, true);
  out.good = Math.max(out.good, x.facts.likes[f.id] || 0);
  out.bad += (x.facts.gripes[f.id] || 0) * 0.5;
  // "no kids' pool" at a hotel everyone praises for its pools is not "no pool"
  if (out.missing && out.good >= 3) {
    out.missing = false;
    out.bad += 1;
  }
  return out;
}

// ---------- class ----------

export type HotelClass = 'luxury' | 'upper' | 'mid';
/** never luxury, whatever an award page or a high-season price says */
const PLAIN_BRANDS = w("mercure|novotel|ibis|holiday inn|hampton|moxy|aloft|courtyard|hyatt (?:place|house|centric)|hilton garden inn|yotel\\w*|residence inn|fairfield|four points|ac hotels?|ramada|citizenm|premier inn|element|caption|tru by|staybridge|towneplace|doubletree|voco|radisson|h10|riu|nh hotels|best western|travelodge|motel one|generator|selina|hostel|capsule|thon|leonardo|scandic|wyndham|days inn|crowne plaza|springhill|iberostar|lopesan|barcelo|vincci|hipotels|be ?live|princess|sandos|occidental");
const UPPER_BRANDS = w('hyatt regency|westin|sheraton|hilton|marriott|pullman|kimpton|autograph|le meridien|renaissance|tribute|curio|tapestry|canopy|indigo|swissotel|movenpick|melia|nh collection|radisson collection|mgallery|vignette|avani|centara|the hoxton|the standard|jdv|dusit|outrigger|unbound');
const LUXURY_BRANDS = w("aman\\w*|janu|four seasons|ritz[- ]carlton|the ritz|st\\.? ?regis|mandarin oriental|park hyatt|rosewood|(?:the )?peninsula|raffles|b[uv]lgari|waldorf astoria|capella|patina|one ?& ?only|six senses|cheval blanc|belmond|oetker|dorchester|maybourne|edition|luxury collection|conrad|fairmont|jw marriott|shangri-?la|banyan tree|anantara|intercontinental|kempinski|sofitel legend|jumeirah|langham|taj|oberoi|leela|andaz|grand hyatt|alila|soneva|singita|como|auberge|montage|pendry|airelles|la reserve|corinthia|rocco forte|regent|hoshinoya|leading hotels\\w*|lhw|relais (?:&|and) chateaux|lxr|cheval|joali|nihi|explora|awasi|and ?beyond|&beyond|zannier|baillie|the okura|bellustar|armani|orient express|viceroy|1 hotels?|nobu|house collective|upper house|wynn|encore|equinox|cipriani");

const fromPrice = (h: Hotel): number | undefined => {
  const m = String(h.priceRange || '').replace(/,/g, '').match(/£\s*(\d+)/);
  return m ? Number(m[1]) : undefined;
};
/** what a night usually costs in pounds, as far as we know */
export const usualPrice = (h: Hotel, x: AskExtra): number | undefined => x.facts.price ?? fromPrice(h);

export function hotelClass(h: Hotel, x: AskExtra): HotelClass {
  const n = plain(`${h.brand} ${h.name}`);
  const awards = (h.officialAwards || []).map((a) => plain(`${a.label} ${a.awardBody}`));
  const keys = Math.max(0, ...awards.map((a) => Number(a.match(/(\d) michelin key/)?.[1] || 0)));
  const top = awards.some((a) => /five-star|50 best/.test(a) || /no\. \d+ hotel in the world/.test(a));
  const price = usualPrice(h, x) ?? 0;
  if (LUXURY_BRANDS.test(n)) return 'luxury';
  if (PLAIN_BRANDS.test(n)) return 'mid';
  const listedTop = awards.some((a) => Number(a.match(/laliste top 1000 \d+: ([\d.]+)/)?.[1] || 0) >= 92);
  if (top || keys >= 2 || listedTop) return 'luxury';
  if (UPPER_BRANDS.test(n)) return price >= 400 ? 'luxury' : 'upper';
  if (price >= 350 || (keys === 1 && price >= 250)) return 'luxury';
  return keys || price >= 180 || awards.length ? 'upper' : 'mid';
}

// ---------- reading the request ----------

export type Wants = {
  luxury?: boolean;
  budget?: boolean;
  /** "four star", "mid-range": nice, not the top */
  middle?: boolean;
  /** "under £200", in pounds */
  maxPrice?: number;
  features: Feature[];
  /** features asked for with praise ("a great bar") */
  praised: string[];
  /** "without a casino" */
  avoid: Feature[];
};

const LUXURY_Q = w("luxur(?:y|ious)(?! collection)|(?:five|5)[- ]?stars?|high[- ]end|top[- ]end|upmarket|upscale|posh|fancy|swanky|opulent|lavish|splurge|de lujo|lujos[oa]s?|de luxo|luxuos[oa]s?|de luxe|deluxe|luxueux|luxus\\w*|di lusso|lussuos[oi]|mewah|cinco estrellas|cinco estrelas|cinq etoiles|cinque stelle|(?:funf|5)[- ]sterne\\w*");
const LUXURY_X = /高級|ラグジュアリー|五つ星|豪华|奢华|五星|럭셔리|고급|5성|فاخر|لوکس/;
const BUDGET_Q = w("cheap|cheapest|budget|affordable|inexpensive|low[- ]cost|good value|great value|best value|value for money|bargains?|not (?:too |very )?expensive|reasonabl[ey]\\w*(?: priced)?|barat[oa]s?|economic[oa]s?|pas cher|bon marche|abordables?|gunstig\\w*|billig\\w*|preiswert\\w*|murah|hemat");
const BUDGET_X = /安い|格安|便宜|经济|平价|저렴|가성비|رخيص|اقتصادي|ارزان/;
const MIDDLE_Q = w('mid[- ]?range|(?:four|4)[- ]?stars?|moderate(?:ly)?(?: priced)?');
const RATE: Record<string, number> = { '£': 1, gbp: 1, pounds: 1, $: 0.78, usd: 0.78, dollars: 0.78, '€': 0.86, eur: 0.86, euros: 0.86 };

/** `toGbp`: today's rates when the app has them; without them a fixed rough rate is near enough for "under $300" */
export function readWants(request: string, toGbp?: (amount: number, unit: string) => number | undefined): Wants {
  const raw = request.toLowerCase();
  const q = ` ${plain(request).replace(/[^a-z0-9$£€+&' -]/g, ' ').replace(/\s+/g, ' ')} `;
  const out: Wants = { features: [], praised: [], avoid: [] };
  const no = (src: RegExp) => new RegExp(`(?:^|[^a-z])(?:without|not|no|avoid(?:ing)?|away from)(?: (?:an?|any|the|too))?${src.source}`).test(q);
  if ((LUXURY_Q.test(q) && !no(LUXURY_Q)) || LUXURY_X.test(raw)) out.luxury = true;
  if (BUDGET_Q.test(q) || BUDGET_X.test(raw)) out.budget = true;
  if (!out.luxury && !out.budget && MIDDLE_Q.test(q)) out.middle = true;
  const cap = q.match(/(?:under|below|less than|up to|max(?:imum)?(?: of)?|no more than|within) ?(£|\$|€)? ?(\d[\d,]{1,5}) ?(gbp|pounds|usd|dollars|eur|euros|£|\$|€)?/);
  if (cap && !/^\s*(?:min|km|mile|metre|meter|hour|room)/.test(q.slice((cap.index ?? 0) + cap[0].length))) {
    const unit = cap[1] || cap[3] || '£';
    const n = Number(cap[2].replace(/,/g, ''));
    out.maxPrice = Math.round(toGbp?.(n, unit) ?? n * (RATE[unit] ?? 1));
  }
  const found = FEATURES.filter((f) => f.q.test(q) || f.x?.test(raw));
  const adults = found.some((f) => f.id === 'adultsonly');
  for (const f of found) {
    if (f.id !== 'adultsonly' && f.id !== 'family' && no(f.q)) out.avoid.push(f);
    else if (!(adults && (f.id === 'family' || f.id === 'kidsclub'))) out.features.push(f);
  }
  const covered = new Set(out.features.flatMap((f) => f.covers || []));
  out.features = out.features.filter((f) => !covered.has(f.id));
  // "good value" and "best hotels" praise nothing in particular; "a great bar" does
  out.praised = out.features.filter((f) => new RegExp(`(?:great|best|amazing|good|excellent|fantastic|top|lovely|nice|beautiful|brilliant|world[- ]class|incredible|stunning|superb|outstanding|proper|really good)(?: [a-z]+)?${f.q.source}`).test(q)).map((f) => f.id);
  return out;
}
export const hasWants = (x: Wants) => Boolean(x.luxury || x.budget || x.middle || x.maxPrice || x.features.length || x.avoid.length);

// ---------- does the hotel fit ----------

export type Fit = { ok: boolean; /** some of the features asked for, and nothing against */ part: boolean; points: number };

/**
 * "Cheap" is cheap for the place: a quarter of the way up its prices, never below £110 or above £250. "Affordable luxury"
 * is the cheaper half of its luxury hotels.
 */
export function budgetCap(prices: number[], luxury = false): number {
  const s = prices.filter((x) => x > 0).sort((a, b) => a - b);
  if (luxury) return s.length ? s[(s.length - 1) >> 1] : 250;
  const q = s.length ? s[Math.floor((s.length - 1) * 0.25)] : 110;
  return Math.min(250, Math.max(110, q));
}

const COMMON = new Set(['bar', 'pool', 'gym', 'food', 'breakfast', 'service', 'spa', 'view']);
export function fits(h: Hotel, want: Wants, x: AskExtra, cap: number): Fit {
  const NOT: Fit = { ok: false, part: false, points: 0 };
  let points = 0;
  const cls = hotelClass(h, x);
  const price = usualPrice(h, x);
  if (want.luxury && cls !== 'luxury') return NOT;
  if (want.middle && (cls === 'luxury' || (price != null && price > 350))) return NOT;
  if (want.maxPrice && (price == null || price > want.maxPrice)) return NOT;
  if (want.budget) {
    if (price == null) return NOT;
    if (price > cap) return NOT;
    points += Math.max(0, 12 - price / 15);
  }
  for (const f of want.avoid) {
    const e = evidence(h, f, x);
    if (e.good > 0 || e.bad > 0) return NOT;
    // its own notes say there is none: exactly what was asked for
    if (e.missing) points += 15;
    // nearly every hotel has one of these, so silence is no proof that this one doesn't
    else if (COMMON.has(f.id)) return NOT;
  }
  let met = 0;
  // no word of a kids club, but families love it: only good enough when no hotel has everything
  let near = 0;
  let need = 0;
  for (const f of want.features) {
    const e = evidence(h, f, x);
    if (f.soft) {
      if (e.missing || e.bad >= 1 || (f.id === 'quiet' && noisy(h))) return NOT;
      points += e.good * 5;
      continue;
    }
    need += 1;
    if (e.missing) return NOT;
    // "adults only": never a hotel families go to, and the real ones before any that only have the pool (29 Dec 2026)
    if (f.id === 'adultsonly') {
      if (e.good) points += 60;
      else if (x.family || x.facts.likes.family || x.facts.likes.kidsclub) return NOT;
    }
    const great = want.praised.includes(f.id);
    // a feature people grumble about is no answer to "a great bar", and a plain listing is no answer either
    const net = e.good - e.bad;
    if (great && e.bad >= 1 && net < 2) return NOT;
    if (e.good > 0 && net > 0) {
      met += 1;
      points += net * (great ? 7 : 5);
    } else if ((f.covers || []).some((id) => evidence(h, featureById.get(id)!, x).good > 1)) near += 1;
  }
  // more of the wishes always beats a better score
  return { ok: met === need, part: met > 0, points: points + (met === need ? 0 : (met + near / 2) * 40) };
}
/** the hotel's own notes complain of noise */
function noisy(h: Hotel): boolean {
  return clauses(h.watchOut).concat(h.redFlags || []).some((c) => {
    const p = plain(c);
    return /(^|[^a-z])(noise|noisy|loud|party atmosphere|nightclub|lively at night)/.test(p) && !/no noise/.test(p);
  });
}

// ---------- the reason shown ----------

export type Reason =
  | { kind: 'words'; text: string; /** the feature it speaks about */ label?: string }
  | { kind: 'guests'; labels: string[] }
  | { kind: 'has'; labels: string[] }
  | { kind: 'price'; gbp: number }
  | { kind: 'awards'; text: string };

/** Why this hotel fits, best first: always good news about what was asked, never a complaint and never an unrelated line. */
export function reasons(h: Hotel, want: Wants, x: AskExtra): Reason[] {
  const out: Reason[] = [];
  const guests: string[] = [];
  const has: string[] = [];
  const said = new Set<string>();
  // what must be there before the moods
  for (const f of [...want.features].sort((a, b) => Number(Boolean(a.soft)) - Number(Boolean(b.soft)))) {
    const e = evidence(h, f, x);
    if (!e.good) {
      // no kids club that we know of, but families love it
      const near = (f.covers || []).map((id) => featureById.get(id)!).find((y) => evidence(h, y, x).good > 1);
      if (near && !want.features.includes(near)) (x.facts.likes[near.id] ? guests : has).push(near.label);
      continue;
    }
    // one line can answer two wishes ("Rooftop bar with a view")
    if (out.some((r) => r.kind === 'words' && clauseSays(r.text, f))) continue;
    if (e.words && !said.has(e.words) && out.length < 2) {
      said.add(e.words);
      out.push({ kind: 'words', text: e.words, label: f.label });
    } else if (x.facts.likes[f.id] && f.id !== 'adultsonly') guests.push(f.label);
    else has.push(f.label);
  }
  if (guests.length) out.push({ kind: 'guests', labels: guests });
  if (has.length) out.push({ kind: 'has', labels: has });
  const price = usualPrice(h, x);
  if ((want.budget || want.maxPrice) && price) out.push({ kind: 'price', gbp: price });
  if (want.luxury && out.length < 2) {
    const text = (h.officialAwards || [])
      .map((a) => String(a.label || '').trim())
      .filter((l) => /michelin key|five-star|50 best/i.test(l))
      .slice(0, 2)
      .join(' · ');
    if (text) out.push({ kind: 'awards', text });
  }
  if (!out.length) {
    const c = clauses(h.standout).concat(clauses(h.verdict)).find(showable);
    if (c) out.push({ kind: 'words', text: tidyClause(c) });
  }
  return out;
}

/** May this line from the phone's model be shown? Only good news, and about what was asked. (English lines only.) */
export function lineFits(line: string, h: Hotel, want: Wants, x: AskExtra): boolean {
  if (NEG.test(calm(plain(line)))) return false;
  const asked = want.features.filter((f) => evidence(h, f, x).good > 0);
  if (asked.length && !asked.some((f) => clauseSays(line, f))) return false;
  // it may not name a feature we have nothing good on ("a lovely pool and spa" where only the pool is known)
  return !FEATURES.some((f) => !f.soft && f.id !== 'service' && clauseSays(line, f) && evidence(h, f, x).good === 0);
}
