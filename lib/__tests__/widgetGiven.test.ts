import test from 'node:test';
import assert from 'node:assert/strict';
import { load } from './helpers/appModules.mjs';
import type { PhotoNotes } from '../widgetGiven';
const { alreadyGiven, givenNote, photosAsked, photosToAsk } = await load('widgetGiven') as typeof import('../widgetGiven');

const H = 3_600_000, T = 1_798_900_000_000;
const jobs = ['a', 'b', 'c'].map((k) => ({ key: k, url: `https://x/${k}.jpg` }));

test('the same plan is not sent twice, a changed one is', () => {
  const n = givenNote('plan', '1.9.7', T);
  assert.equal(alreadyGiven(n, 'plan', '1.9.7', T + H), true);
  assert.equal(alreadyGiven(n, 'plan 2', '1.9.7', T + H), false);
  assert.equal(alreadyGiven(n, 'plan', '1.9.8', T + H), false);
  assert.equal(alreadyGiven(n, 'plan', '1.9.7', T + 4 * H), false);
  assert.equal(alreadyGiven(n, 'plan', '1.9.7', T - H), false);
  assert.equal(alreadyGiven(null, 'plan', '1.9.7', T), false);
  assert.equal(alreadyGiven('{broken', 'plan', '1.9.7', T), false);
});
test('every photo saved: not asked for again for 13 days', () => {
  const n = photosAsked(jobs, 3, {}, T);
  assert.equal(photosToAsk(jobs, n, T + H).length, 0);
  assert.equal(photosToAsk(jobs, n, T + 14 * 24 * H).length, 3);
});
test('small photos saved again and again stop after the second time', () => {
  let n: PhotoNotes = photosAsked(jobs, 1, {}, T);
  assert.equal(photosToAsk(jobs, n, T + H).length, 3);
  n = photosAsked(jobs, 1, n, T + H);
  assert.equal(photosToAsk(jobs, n, T + 2 * H).length, 0);
});
test('no internet: asked again next time, however often', () => {
  let n: PhotoNotes = photosAsked(jobs, 0, {}, T);
  n = photosAsked(jobs, 0, n, T + H);
  assert.equal(photosToAsk(jobs, n, T + 2 * H).length, 3);
});
test('a new hotel or a new photo is asked for by itself', () => {
  const n = photosAsked(jobs, 3, {}, T);
  assert.deepEqual(photosToAsk([...jobs, { key: 'd', url: 'https://x/d.jpg' }], n, T + H).map((j) => j.key), ['d']);
  assert.deepEqual(photosToAsk([{ key: 'a', url: 'https://x/a2.jpg' }, jobs[1]], n, T + H).map((j) => j.key), ['a']);
});
