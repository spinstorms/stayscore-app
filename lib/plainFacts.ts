/**
 * The fact lines come from hotel lists in their own words: "Airport transfers available (nearest code: MLE)", "Outdoor pool
 * (heating not listed)". A person wants "From MLE airport" and "Outdoor pool". Says nothing the line itself doesn't.
 */
export type PlainFact = { label: string; value: string; /** what goes in {0} of `value` */ code?: string };

const SAME: Record<string, string> = {
  'full-service spa & wellness': 'Spa',
  'heated pool confirmed': 'Heated pool',
  'private beach area': 'Private beach',
  'private beach with snorkeling/diving access': 'Private beach, snorkelling and diving',
  'direct beachfront / coastal access': 'By the sea',
  'airport shuttle / transfer service listed': 'Airport transfers',
};

export function plainFact(label: string, value: string): PlainFact {
  const code = /^airport transfers (?:available|listed)\s*\((?:nearest code:\s*)?([A-Z]{3})\)$/i.exec(value)?.[1];
  if (code) return { label, value: 'From {0} airport', code: code.toUpperCase() };
  const near = /^nearest airport code:\s*([A-Z]{3})$/i.exec(value)?.[1];
  if (near) return { label: 'Nearest airport', value: near.toUpperCase() };
  const v = value.replace(/\s*\(heating not listed\)$/i, '').replace(/ on property$/i, '');
  const plain = SAME[v.toLowerCase()] ?? v;
  // a spa under the word Pool says the wrong thing
  if (label === 'Pool & Heating') return { label: plain === 'Spa' ? 'Spa' : 'Pool', value: plain };
  if (label === 'Beach & Reef' && !/reef/i.test(plain)) return { label: 'Beach', value: plain };
  return { label, value: plain };
}

/** Why those months, in a few words. Keyed by the note in climate-rules.json, which the website writes in full. */
const WHY: Record<string, string> = {
  'Calmest seas & best diving in Apr–May and Oct–Nov transition windows': 'Calm sea, clear water',
  'Cool, dry winter & spring avoiding Jan–Mar cyclone season': 'Outside cyclone season',
  'Dry south & west coast season with calm seas': 'Dry, with a calm sea',
  'Dry NE monsoon, calmest lagoons & clearest house-reef visibility': 'Calm sea, clear water',
  'Dry season with sunny skies & lower humidity, cooler nights in the hills': 'Dry, sunny, cool nights',
  'Dry season with sunny skies, lower humidity & calm seas': 'Dry, with a calm sea',
  'Gulf of Thailand dry window (avoids Oct–Dec NE monsoon)': 'Dry and sunny',
  'Cool dry season & calm Andaman Sea conditions': 'Dry, with a calm sea',
  'Cool dry season & calm Gulf of Thailand seas': 'Dry, with a calm sea',
  'Cool dry season, the least humid months': 'Cooler, with the least rain',
  'Dry winter season with lower humidity and clear turquoise lagoons': 'Dry and sunny',
  'Dry trade-wind season outside Nov–Apr cyclone window': 'Outside cyclone season',
  'Dry season with lower hurricane & summer sargassum seaweed risk': 'Dry, outside hurricane season',
  'Dry Pacific season with sunny skies and whale-watching in winter': 'Dry and sunny, whales in winter',
  'Dry season with clearest coastal water & trail access': 'Dry and sunny',
  'Prime snowpack in winter; crisp alpine hiking & lakes in summer': 'Snow in winter, hiking in summer',
  'Pleasant 22–30°C sunshine avoiding extreme summer heat': 'Sunny, without the summer heat',
  'Cool dry season outside summer heat and Jun–Sep monsoon': 'Cooler, with the least rain',
  'Cherry blossom spring & crisp autumn foliage seasons': 'Cherry blossom or autumn leaves',
  'Mild, clear spring & autumn between humid summers and freezing winters': 'Mild and clear',
  'Drier, less humid months across East & Southeast Asia': 'Cooler, with the least rain',
  'Dry safari game-viewing season with sparse bush & wildlife concentrations': 'The best time to see animals',
  'Warm, dry austral summer ideal for beaches & wine country': 'Warm and sunny',
  'Warm Southern Hemisphere spring, summer & early autumn': 'Warm and sunny',
  'Europe\'s warm year-round subtropical islands — sunny 21–27°C beaches even in winter': 'Warm all year, even in winter',
  'Warm Mediterranean sunshine & full seasonal beach-club openings': 'Warm and sunny',
  'Long daylight hours, mild temperatures & peak garden/terrace season': 'Long, mild days',
  'Warm year-round; Apr–Oct driest, Dec–Mar peak whale-watching': 'Warm all year, even in winter',
  'Warm spring/summer weather & wine harvest months in South America': 'Warm, with the wine harvest',
  'Comfortable sunny winter/spring escaping summer heat & humidity': 'Sunny, without the summer heat',
  'Pleasant spring, summer & crisp autumn travel seasons': 'Mild and clear',
  'Mild shoulder-season conditions': 'Mild and clear',
};

export const whyMonths = (note: string): string => WHY[note] ?? note;

const JOIN = /\s*(?:[,;:+]|\s[–—]|\swith|\soffering|\sfeaturing|\scombining)\s/g;
const AND = /\s(?:and|&)\s/g;

// words that promise another word: a line never ends on one
const LOOSE = /\s(?:adjacent|next|to|of|a|an|the|just|over|toward|towards|across|on|in|at|by|for|with|within|into|off|between|beyond|but|most|and|sister|cascading|hanging|spread|wrapped|set|perched|built|located|hidden|centered|centred|calm|pristine|quiet|private|secluded|\/|just \d+(?:[–-]\d+)? minutes|widely ranked)$/i;
const tidy = (s: string): string => { let x = s.trim().replace(/[.,;/\s]+$/, ''); while (LOOSE.test(x)) x = x.replace(LOOSE, ''); return x; };

/** One whole thought of about `max` letters: cut where the sentence itself pauses, never in the middle of a word. */
function clause(text: string, max: number): string {
  const s = tidy(text.replace(/\s\/\s/g, ', '));
  if (s.length <= max) return s;
  // the first pause that leaves a finished thought
  const pause = [...s.matchAll(JOIN)].map((m) => m.index).find((i) => i >= 14 && i <= max && !LOOSE.test(s.slice(0, i)));
  if (pause) return s.slice(0, pause);
  // "very friendly, professional and cooperative staff" is one thought, however it is cut
  if (/^[^,]+, \S+ (?:and|&) \S+ \S+$/.test(s) && s.length <= max + 14) return s;
  const and = [...s.matchAll(AND)].map((m) => m.index).filter((i) => i >= 14 && i <= max).pop();
  if (and) return tidy(s.slice(0, and));
  const short = s.slice(0, max + 1);
  const weak = [...short.matchAll(/\s(?:around|overlooking|adjacent to|next to|near|just|steps|on|in|at|from|by|inside)\s/g)].map((m) => m.index).filter((i) => i >= 14).pop();
  return tidy(weak ? short.slice(0, weak) : short.slice(0, short.lastIndexOf(' ')));
}

/** A hotel's best line for a small tile: "Stunning views" over "Exceptional service", or one whole thought of a longer one. */
export function tileLine(text: string): string {
  const parts = text.replace(/\s*\([^)]*\)/g, '').split(/\s*•\s*/).filter(Boolean);
  return parts.length > 1 ? parts.slice(0, 2).map((p) => clause(p, 40)).join('\n') : clause(parts[0] ?? text, 66);
}

/** "None mentioned" (17 hotels, under Know before you book), or a line about the reviewer: "Loyal Marriott member" */
export const saysNothing = (line: string): boolean =>
  /^(none( (mentioned|reported|noted|specified|given))?(\s*•.*)?|no negative (aspects|points|comments) mentioned.*|n\/a|null|all)$/i.test(line) ||
  /^(loyal|long-?time|returning) [\w ]*\b(member|guest|visitor)\b/i.test(line);
