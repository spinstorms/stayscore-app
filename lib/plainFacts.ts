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
