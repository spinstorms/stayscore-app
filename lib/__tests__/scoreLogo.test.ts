import assert from 'node:assert/strict';
import { test } from 'node:test';
// @ts-ignore: node runs the .ts file itself
import { logoTier } from '../scoreLogo.ts';

const KEY = { label: '1 MICHELIN Key', sourceUrl: 'https://guide.michelin.com/x' };
const LOTS: number[] = [900, 300, 120];
const h = (counts: number[], awards: any[] = [KEY], visitedByUs = false) =>
  ({ visitedByUs, coverageType: visitedByUs ? 'Full Review' : 'Global Directory', officialAwards: awards, verifiedGuest: { licensed: { sources: counts.map((c, i) => ({ name: `s${i}`, rating: 9.8, scale: 10, normalized100: 98, reviewCount: c })) } } }) as any;

test('gold: 97%, an expert award and enough reviews', () => {
  assert.equal(logoTier(97, h(LOTS)), 'gold');
  assert.equal(logoTier(96, h(LOTS)), 'plain');
  assert.equal(logoTier(99, h(LOTS, [])), 'plain');
});
test('three sites with 100 reviews each and 1,000 in all', () => {
  assert.equal(logoTier(100, h([29563])), 'plain');
  assert.equal(logoTier(98, h([21132, 1237])), 'plain');
  assert.equal(logoTier(98, h([5000, 400, 99])), 'plain');
  assert.equal(logoTier(98, h([300, 300, 300])), 'plain');
});
test('only inspectors and panels count as an expert award', () => {
  const a = (label: string, sourceUrl: string) => logoTier(98, h(LOTS, [{ label, sourceUrl }]));
  assert.equal(a('Forbes Five-Star', 'https://www.forbestravelguide.com/x'), 'gold');
  assert.equal(a('Forbes Four-Star', 'https://www.forbestravelguide.com/x'), 'plain');
  assert.equal(a('No. 3 Hotel in the World', 'https://www.theworlds50best.com/x'), 'gold');
  assert.equal(a('No. 3 Hotel in the World', 'https://www.travelandleisure.com/x'), 'plain');
  assert.equal(a('LaListe 98/100', 'https://www.laliste.com/x'), 'plain');
});
test('where we stayed: recommended from 90%, both when it is gold too', () => {
  assert.equal(logoTier(90, h([], [], true)), 'ours');
  assert.equal(logoTier(89, h(LOTS, [KEY], true)), 'plain');
  assert.equal(logoTier(97, h(LOTS, [KEY], true)), 'goldOurs');
  assert.equal(logoTier(98, h([], [], true)), 'ours');
});
test('a short clip of a hotel is not a stay (Oliver, 28 Dec 2026)', () => {
  const clip = { ...h(LOTS, [], true), coverageType: 'Short Tour' };
  assert.equal(logoTier(96, { ...clip, id: 'kin-house-wiltshire' }), 'plain');
  assert.equal(logoTier(95, { ...clip, id: 'hiliwatu-ubud' }), 'ours');
});
