/**
 * Prints what Ask StayOdds answers, on the website's local copy of the data and without any phone AI:
 *   node --experimental-strip-types scripts/ask-try.mjs "Luxury hotel in Tokyo with a great bar" "Budget hotel in London"
 * Read the answers with common sense after changing lib/askRules.ts or scripts/ask-facts.mjs.
 * With --fixture it saves the hotels the tests use (lib/__tests__/fixtures/ask-hotels.json).
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { load } from '../lib/__tests__/helpers/appModules.mjs';

const read = (f) => JSON.parse(readFileSync(f, 'utf8'));
const saved = (f) => {
  const x = read(new URL(`../assets/data/${f}`, import.meta.url));
  return x.hotels || x.h || x;
};
const d = read(`${homedir()}/tmp/uncharted-itinerary-live/data/app-tables.json`);
const { hotels } = load('payload').buildPayload({
  props: d.properties, facts: d.property_facts, fhReviews: d.first_hand_reviews, licensedScores: d.licensed_guest_scores, awards: d.official_awards,
  editorial: d.editorial_ratings, ytReviews: d.youtube_reviews, bookingLinks: [], videosRes: {}, affRes: {},
  savedRatings: { tripadvisor: saved('tripadvisor.json'), google: saved('google-ratings.json'), extra: saved('extra-sources.json') },
});
const { askSearch, askReasons } = load('onDeviceAI');
const { computeStayOdds } = load('scoring');

const args = process.argv.slice(2);
if (args.includes('--fixture')) {
  const facts = saved('ask-facts.json');
  const keep = (h) => /tokyo|london|dubai|kyoto/i.test(`${h.location} ${h.name}`) || /\bbali\b/i.test(`${h.location} ${h.name}`) || (h.country === 'United Kingdom' && (h.lat > 55 || /thornbury/i.test(h.name))) || (h.country === 'Mexico' && /cabo|canc/i.test(h.location)) || (/chalet/i.test(h.name) && h.lat > 40) || ['curtain-bluff-antigua', 'mauna-lani-auberge-hawaii', 'arctic-bath', 'eq', 'kimpton-maa-lai-bangkok'].includes(h.id);
  // only what the search reads: a film's title is never evidence, and links and pictures are not needed
  const small = hotels.filter(keep).map((h) => ({ ...h, bookingLinks: [], thumbnail: '', bookingUrl: '', shorts: [], photoCredit: null, youtubeReviews: (h.youtubeReviews || []).filter((y) => !/^video:/i.test(y.takeaway || '')) }));
  writeFileSync(new URL('../lib/__tests__/fixtures/ask-hotels.json', import.meta.url), `${JSON.stringify({ hotels: small, facts: Object.fromEntries(small.map((h) => [h.id, facts[h.id]])) })}\n`);
  console.log(`${small.length} hotels saved for the tests`);
}
for (const q of args.filter((a) => !a.startsWith('--'))) {
  const list = askSearch(q, hotels, null, 8);
  const why = askReasons(list);
  console.log(`\n${q}  (${list.length})`);
  list.slice(0, 6).forEach((h, i) => console.log(`${i + 1}. ${h.name} · ${h.location} · ${computeStayOdds(h).overallIndex}% · ${why[h.id] || ''}`));
}
