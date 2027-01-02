import assert from 'node:assert/strict';
import { test } from 'node:test';
import { load } from './helpers/appModules.mjs';
const w = await load('worthMath') as typeof import('../worthMath'), f = await load('flightPriceMath') as typeof import('../flightPriceMath'), l = await load('loyalty') as typeof import('../loyalty');
const vana = { name: 'Vana Belle, a Luxury Collection Resort, Koh Samui', brand: 'The Luxury Collection (Marriott)', country: 'Thailand', region: 'Asia' };
const usd = (g: number) => g * 1.32;

test('Platinum picks breakfast at a Luxury Collection hotel, and the points never make the night cheaper', () => {
  const b = w.benefitOf('marriott', 'Platinum Elite', vana)!;
  assert.equal(b.f, 'choice');
  const p = w.pointsOf('marriott', b, vana, 620, usd)!;
  assert.equal(Math.round(p.points), 12276);
  const r = w.worthOf({ room: 620, out: 12, benefit: b, points: p });
  assert.deepEqual([r.breakfast, r.free, r.real], [0, 'status', 620]);
});
test('no breakfast choice at Ritz-Carlton or EDITION', () => {
  for (const name of ['The Ritz-Carlton, Koh Samui', 'The Sanya EDITION']) assert.ok(!['choice', 'always'].includes(w.benefitOf('marriott', 'Platinum Elite', { ...vana, name, brand: name.includes('Ritz') ? 'The Ritz-Carlton' : 'EDITION' })!.f!), name);
});
test('Accor: every day in Asia Pacific, weekends only elsewhere and then never counted', () => {
  const at = (country: string, region: string) => w.benefitOf('accor', 'Diamond', { name: 'Sofitel Legend', brand: 'Sofitel', country, region })!;
  assert.equal(at('Vietnam', 'Asia').f, 'always');
  assert.equal(at('France', 'Europe').f, 'weekend');
  assert.equal(w.worthOf({ room: 300, out: 22, benefit: at('France', 'Europe'), points: null }).breakfast, 22);
});
test('a Hilton in the United States gives a credit, and it can only pay for breakfast', () => {
  const b = w.benefitOf('hilton', 'Diamond', { name: 'Conrad New York Downtown', brand: 'Conrad', country: 'United States', region: 'Americas' })!;
  assert.deepEqual([b.f, b.n], ['credit', [50, 'USD']]);
  assert.equal(w.worthOf({ room: 400, out: 35, benefit: b, points: null, nightCredit: 38 }).real, 400);
});
test('where the sources disagree (Kimpton) breakfast is never counted as free', () => {
  const b = w.benefitOf('ihg', 'Diamond Elite', { name: 'Kimpton Kitalay Samui', brand: 'Kimpton', country: 'Thailand', region: 'Asia' })!;
  assert.equal(w.worthOf({ room: 425, out: 12, benefit: b, points: null }).real, 437);
});
test('breakfast in the rate is never counted twice, and no status means nothing is guessed', () => {
  assert.equal(w.worthOf({ room: 455, included: true, out: 12, benefit: null, points: null }).real, 455);
  assert.equal(w.benefitOf('marriott', undefined, vana), null);
  assert.equal(w.benefitOf('taj', 'Gold', vana), null);
});
test('every status in the table is one the app offers', async () => {
  const t = (await import('../status-benefits.json', { with: { type: 'json' } })).default as Record<string, { t: Record<string, unknown>; by?: { t?: string[] }[] }>;
  for (const [id, row] of Object.entries(t)) {
    const tiers = l.programmeById(id)?.tiers;
    assert.ok(tiers, id);
    for (const k of [...Object.keys(row.t), ...(row.by ?? []).flatMap((r) => r.t ?? [])]) assert.ok(tiers!.includes(k), `${id}: ${k}`);
  }
});

const now = new Date('2027-01-02T12:00:00Z');
const file = { v: 1 as const, at: '2027-01-02', p: { BKK: { u: '2027-01-02', m: { '2027-01': [437, 'CA', 1, '2027-01-18', '2027-02-01'] as never, '2027-02': [391, 'HU', 1, '2027-02-24', '2027-03-10'] as never }, n: [380, 'BA', '2027-04-06', '2027-04-27'] as never } } };
test('flight prices: the lowest month, empty months stay empty, a nonstop fare lowers its own month', () => {
  const r = f.faresIn(file, 'LHR', 'BKK', now)!;
  assert.equal(r.months.length, 12);
  assert.deepEqual([r.months[r.low].key, r.months[r.low].fare![0], r.months[2].fare, r.nonstop![0]], ['2027-04', 380, null, 380]);
  assert.equal(f.fareLink(r, r.months[1].fare!, '9'), 'https://www.aviasales.com/search/LON2402BKK10031?marker=9');
});
test('flight prices: nothing for the same city, an unknown place, or a file four days old', () => {
  assert.equal(f.faresIn(file, 'BKK', 'DMK', now), null);
  assert.equal(f.faresIn(file, 'LHR', 'USM', now), null);
  assert.equal(f.faresIn(file, 'LHR', 'BKK', new Date('2027-01-07T12:00:00Z')), null);
});
