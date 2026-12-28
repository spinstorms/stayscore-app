import assert from 'node:assert/strict';
import { test } from 'node:test';
// @ts-ignore: node runs the .ts file itself
import { logoTier } from '../scoreLogo.ts';

const h = (sites: [number, number][], visitedByUs = false) =>
  ({ visitedByUs, verifiedGuest: { licensed: { sourceName: 'x', normalized100: 98, sources: sites.map(([n, c], i) => ({ name: `s${i}`, rating: n / 10, scale: 10, normalized100: n, reviewCount: c })) } } }) as any;

test('gold needs 98% and sites that agree', () => {
  assert.equal(logoTier(99, h([[100, 320], [96, 134]])), 'gold');
  assert.equal(logoTier(97, h([[100, 320], [96, 134]])), 'plain');
});
test('one site alone never makes gold, however many reviews', () => {
  assert.equal(logoTier(98, h([[100, 29563]])), 'plain');
  assert.equal(logoTier(98, h([[100, 3152], [89, 36], [84, 35]])), 'plain');
  assert.equal(logoTier(98, h([[100, 21132], [100, 1237], [94, 371]])), 'plain');
});
test('too few reviews: no gold', () => {
  assert.equal(logoTier(100, h([[100, 60], [100, 60]])), 'plain');
  assert.equal(logoTier(100, { visitedByUs: false } as any), 'plain');
});
test('where we stayed the score is enough', () => {
  assert.equal(logoTier(96, h([[96, 40]], true)), 'ours');
  assert.equal(logoTier(98, h([], true)), 'goldOurs');
  assert.equal(logoTier(94, h([[99, 900]], true)), 'plain');
});
test('Trip.com is not one of the two sites', () => {
  const x = h([[100, 29563], [96, 5990]]); x.verifiedGuest.licensed.sources[1].name = 'Trip.com';
  assert.equal(logoTier(98, x), 'plain');
});
