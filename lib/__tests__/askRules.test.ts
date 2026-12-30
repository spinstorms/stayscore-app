import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
// @ts-ignore: plain JavaScript, loads the app's files as the phone does
import { load } from './helpers/appModules.mjs';

/** Real StayOdds hotels in the places asked about, saved by scripts/ask-try.mjs --fixture on 28 Dec 2026. */
const saved = JSON.parse(readFileSync(new URL('./fixtures/ask-hotels.json', import.meta.url), 'utf8'));
const hotels = saved.hotels as any[];
const rules = load('askRules');
const ai = load('onDeviceAI');
const i18n = load('i18n');
const says = (line: string, id: string, bad = false) => rules.clauseSays(line, rules.featureById.get(id), bad);
/** the answer, with no phone AI unless its filters are given */
function ask(q: string, filters: any = null) {
  const list = ai.askSearch(q, hotels, filters, 8) as any[];
  const why = ai.askReasons(list) as Record<string, string>;
  return { list, ids: list.map((h) => h.id), names: list.map((h) => h.name).join(' | '), why };
}
const COMPLAINT = /\b(no|not|without|overpriced|expensive|poor|dated|noisy|closed|disappoint\w*|limited|lacks?)\b/i;
const goodReasons = (r: ReturnType<typeof ask>) => {
  for (const h of r.list) {
    assert.ok(r.why[h.id], `${h.name} has no reason`);
    assert.doesNotMatch(r.why[h.id], COMPLAINT, h.name);
  }
};
const LUXURY_CLASS = (h: any) => rules.hotelClass(h, { facts: rules.unpackFacts(saved.facts[h.id]) });

test('what a line says about a feature', () => {
  assert.equal(says('No lounge/bar and no onsen at this property', 'bar'), 'missing');
  assert.equal(says('No lounge/bar and no onsen at this property', 'onsen'), 'missing');
  assert.equal(says('On-site restaurants and bars considered overpriced', 'bar', true), 'bad');
  assert.equal(says('High prices for on-site food and drinks (bar/restaurant)', 'bar', true), 'bad');
  assert.equal(says('Our favourite was the incredible bar', 'bar'), 'praised');
  assert.equal(says('The rooftop bar was not to be missed', 'rooftopbar'), 'has');
  assert.equal(says('A room with a minibar', 'bar'), null);
  assert.equal(says('The mini bar was great', 'bar'), null);
  assert.equal(says('This hotel raises the bar', 'bar'), null);
  assert.equal(says('The pool was closed for renovation', 'pool'), 'missing');
  assert.equal(says('We wish there was a pool', 'pool'), 'missing');
  // it has one, and guests want a better one
  assert.equal(says('Lack of roomier bar', 'bar'), null);
  assert.equal(says('Needs a bigger pool', 'pool'), null);
  assert.equal(says('Beautiful pools and gardens', 'pool'), 'praised');
});

test('reading a request', () => {
  const w = rules.readWants('Luxury hotel in Tokyo with a great bar');
  assert.equal(w.luxury, true);
  assert.deepEqual(w.features.map((f: any) => f.id), ['bar']);
  assert.deepEqual(w.praised, ['bar']);
  assert.deepEqual(rules.readWants('hotel with a rooftop bar').features.map((f: any) => f.id), ['rooftopbar']);
  assert.deepEqual(rules.readWants('no children please').features.map((f: any) => f.id), ['adultsonly']);
  assert.deepEqual(rules.readWants('resort without a casino').avoid.map((f: any) => f.id), ['casino']);
  assert.equal(rules.readWants('hotel under £200').maxPrice, 200);
  assert.equal(rules.readWants('within 20 minutes of the airport').maxPrice, undefined);
  assert.equal(rules.readWants('five-star hotel').luxury, true);
  assert.equal(rules.readWants('Luxushotel mit Wellnessbereich').luxury, true);
  assert.equal(rules.readWants('cheap and cheerful').budget, true);
  assert.equal(rules.hasWants(rules.readWants('best hotel in Rome')), false);
});

test('luxury hotel in Tokyo with a great bar', () => {
  // with no AI, with a sensible model, and with one that files "Luxury" as a brand and adds a wish of its own
  for (const f of [null, { place: 'Tokyo', keywords: ['luxury', 'bar'] }, { place: 'Tokyo, Japan', brand: 'Luxury', keywords: ['great bar', 'spa'], firstHandOnly: true }]) {
    const r = ask('Luxury hotel in Tokyo with a great bar', f);
    assert.ok(r.list.length >= 3, r.names);
    assert.ok(r.ids.includes('park-hyatt-tokyo') && r.ids.includes('the-prince-gallery-tokyo-kioicho-a-luxury-collection-hotel'), r.names);
    for (const no of ['mercure-tokyo-haneda-airport', 'fufu-tokyo-ginza', 'the-prince-park-tower-tokyo', 'the-tokyo-edition-toranomon']) assert.ok(!r.ids.includes(no), no);
    for (const h of r.list) {
      assert.equal(LUXURY_CLASS(h), 'luxury', h.name);
      assert.match(r.why[h.id], /\bbar\b/i, h.name);
    }
    goodReasons(r);
  }
});

test('budget in London is cheap, and says the price', () => {
  const r = ask('Budget hotel in London');
  assert.ok(r.list.length);
  for (const h of r.list) {
    assert.ok(rules.unpackFacts(saved.facts[h.id]).price <= 250, h.name);
    assert.match(r.why[h.id], /£\d+ a night/);
  }
  assert.ok(!r.ids.includes('hotel-41'));
});

test('family pool in Dubai', () => {
  const r = ask('Family pool in Dubai');
  assert.equal(r.list.length, 8);
  assert.ok(r.ids.includes('atlantis-the-palm') || /Atlantis/.test(r.names), r.names);
  for (const h of r.list) assert.match(r.why[h.id], /pool|aquapark/i, h.name);
  goodReasons(r);
});

test('quiet spa in Bali', () => {
  const r = ask('Quiet spa in Bali');
  assert.ok(r.list.length >= 5);
  for (const h of r.list) {
    assert.match(r.why[h.id], /spa/i, h.name);
    assert.doesNotMatch(`${h.watchOut}`, /\bnoisy?\b|\bnoise\b/i, h.name);
  }
  goodReasons(r);
});

test('no children means the whole hotel is for adults', () => {
  const r = ask('Hotel in Mexico with no children');
  assert.ok(r.list.length >= 3, r.names);
  // it has an adults-only pool or a neighbour that is adults only, and takes children itself
  for (const no of ['grand-velas-los-cabos', 'nizuc-resort-spa-cancun', 'waldorf-astoria-riviera-maya']) assert.ok(!r.ids.includes(no), no);
  // the region is "Mexico & Caribbean", the question was Mexico
  for (const h of r.list) assert.equal(h.country, 'Mexico', h.name);
  const family = ask('Family hotel in Mexico with a pool');
  for (const id of r.ids) assert.ok(!family.ids.includes(id), id);
});

test('a city with a rooftop bar', () => {
  const r = ask('City hotel with a rooftop bar');
  assert.ok(r.list.length >= 2);
  for (const h of r.list) assert.match(r.why[h.id], /rooftop|sky ?bar/i, h.name);
});

test('ski chalet in the Alps with a spa', () => {
  const r = ask('Cosy ski chalet in the Alps with a spa');
  assert.ok(r.list.length >= 2, r.names);
  for (const h of r.list) assert.match(r.why[h.id], /spa/i, h.name);
});

test('a hot spring in Kyoto, dogs in Scotland', () => {
  for (const h of ask('Hotel in Kyoto with an onsen').list) assert.match(h.location, /Kyoto/);
  const dogs = ask('Dog friendly hotel in Scotland');
  assert.ok(dogs.ids.includes('newhall-mains'));
  assert.ok(!/Thornbury/.test(dogs.names), 'Thornbury is near Bristol');
});

test('without a bar: only a hotel that says so', () => {
  // none does: "No lounge/bar" was about the Mitsui Garden Hotel, whose reviews FUFU Tokyo Ginza carried until 28 Dec 2026
  assert.deepEqual(ask('Hotel in Tokyo without a bar').ids, []);
});

test('affordable luxury is luxury, and the cheaper half', () => {
  const r = ask('Affordable luxury in Tokyo');
  assert.ok(r.list.length);
  for (const h of r.list) assert.equal(LUXURY_CLASS(h), 'luxury');
  assert.ok(!r.ids.includes('aman-tokyo'));
});

test('nothing fits: nothing shown, and a wrong word is not a hotel name', () => {
  assert.equal(ask('Cheap hotel in Dubai with an onsen').list.length, 0);
  assert.ok(!ask('Northern lights hotel with a sauna').ids.includes('mauna-lani-auberge-hawaii'));
});

test('a hotel or a brand by name still works', () => {
  assert.equal(ask('Park Hyatt Tokyo').ids[0], 'park-hyatt-tokyo');
  for (const h of ask('Luxury Collection hotel in Tokyo').list) assert.match(`${h.brand} ${h.name}`, /Luxury Collection/);
});

test('"any others?" and "something cheaper" keep the wishes', () => {
  const first = ask('Luxury hotel in Tokyo with a pool');
  const more = ask('any others?');
  assert.ok(more.list.length);
  for (const h of more.list) {
    assert.ok(!first.ids.includes(h.id));
    assert.equal(LUXURY_CLASS(h), 'luxury', h.name);
  }
});

test('a line from the phone AI is shown only when it is good news about what was asked', async () => {
  const r = ask('Luxury hotel in Tokyo with a great bar');
  const [a, b, c] = r.list;
  let prompt = '';
  (globalThis as any).testBridge = {
    aiStatus: () => ({ available: true, engine: 'apple-intelligence' }),
    aiGenerate: async (_i: string, p: string) => {
      prompt = p;
      return JSON.stringify([
        { id: a.id, why: 'A sky-high bar with wonderful city views.' },
        { id: b.id, why: 'The bar is considered overpriced by some guests.' },
        { id: c.id, why: 'A free shuttle bus to the airport.' },
      ]);
    },
  };
  await ai.aiStatus(true);
  const w = await ai.whyEachFits('Luxury hotel in Tokyo with a great bar', r.list);
  assert.deepEqual(Object.keys(w), [a.id]);
  // the model never even sees the complaints
  for (const h of r.list) if (h.watchOut) assert.ok(!prompt.includes(h.watchOut), h.name);
  delete (globalThis as any).testBridge;
});

test('reasons in other languages use translated words, never English', () => {
  i18n.setLanguage?.('de');
  if (i18n.getLanguage() !== 'de') return;
  const r = ask('Luxury hotel in Tokyo with a great bar');
  for (const h of r.list) assert.doesNotMatch(r.why[h.id], /Guests love|Shinjuku/);
  i18n.setLanguage('en');
});

test('everyday words are not a hotel name', () => {
  // "for two" listed The Twenty Two, in London and New York (29 Dec 2026)
  assert.doesNotMatch(ask('Quiet beach hotel for two in Bali').names, /Twenty Two/);
  assert.doesNotMatch(ask('hotel for two in London with a spa').names, /^The Twenty Two$/);
  assert.match(ask('The Twenty Two London').names, /Twenty Two/);
  // a name counts only in the place that was asked for
  for (const h of ask('hideaway in Bali').list) assert.match(`${h.location} ${h.region} ${h.name}`, /bali/i);
});

test('adults only never means a hotel families love', () => {
  for (const q of ['Adults-only hotel in Bali with a private pool villa', 'adults only hotel in London with a spa']) {
    for (const h of ask(q).list) assert.ok(!rules.unpackFacts(saved.facts[h.id]).likes.family, `${q}: ${h.name}`);
  }
});

test('hotels you filmed or stayed in are only ever our own stays', () => {
  const { weStayed } = load('scoreLogo');
  for (const q of ['hotels you filmed in bali', 'hotels you have stayed in', 'where in indonesia have you filmed']) {
    const { list, names } = ask(q);
    assert.ok(list.length, q);
    assert.ok(list.every((h) => weStayed(h)), `${q}: ${names}`);
  }
  // nowhere we have been: better no answer than hotels we never went to
  assert.equal(ask('hotels you filmed in mexico').list.length, 0);
  // a question without those words changes nothing
  assert.ok(ask('quiet beach hotel in bali').list.some((h) => !weStayed(h)));
});
