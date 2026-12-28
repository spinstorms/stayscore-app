/**
 * Makes assets/data/ask-facts.json, read by Ask StayOdds (lib/askRules.ts): for each hotel what a night usually costs and
 * which features guests mention gladly or grumble about in their own reviews. Only letters and numbers go in, no quotes.
 * From the local copy of the website's data, so nothing is downloaded. Run it when hotels, prices or reviews are refreshed,
 * and always after adding a feature to FEATURES:
 *   node --experimental-strip-types scripts/ask-facts.mjs [~/tmp/uncharted-itinerary-live]
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { factsFromQuotes, packFacts } from '../lib/askRules.ts';
import { hotelYear } from '../lib/priceYearMath.ts';

const site = process.argv[2] || `${homedir()}/tmp/uncharted-itinerary-live`;
const read = (f) => JSON.parse(readFileSync(`${site}/data/${f}`, 'utf8'));
const { hotels } = read('stayodds-directory.json');
const quotes = read('guest-quotes.json');
const year = read('price-year.json');
const today = new Date().toISOString().slice(0, 10);

const h = {};
let priced = 0;
for (const x of hotels) {
  const usual = hotelYear(year, x.id, today)?.usual ?? x.priceSnapshot?.nightlyGbp;
  if (usual) priced += 1;
  const line = packFacts(factsFromQuotes(quotes[x.id]?.quotes || [], usual));
  if (line) h[x.id] = line;
}
writeFileSync(new URL('../assets/data/ask-facts.json', import.meta.url), `${JSON.stringify({ made: today, h })}\n`);
console.log(`${Object.keys(h).length} hotels, ${priced} with a price`);
