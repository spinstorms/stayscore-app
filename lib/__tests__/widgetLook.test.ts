import assert from 'node:assert/strict';
import { test } from 'node:test';
// @ts-ignore: plain JavaScript, loads the app's files as the phone does
import { load } from './helpers/appModules.mjs';

const maker = load('widgetMaker');
const ctx = { trips: [{ id: 't1', name: 'Bangkok' }], hotels: [] };
const base = { id: 'r1', name: 'Bangkok', subject: { kind: 'trip', tripId: 't1' }, blocks: ['countdown', 'flight'], look: 'photo', accent: 'coral', prompt: '', created: 1 };

test('lighter and darker change the look and nothing else (Oliver, 29 Dec 2026)', () => {
  for (const [words, look] of [['Make it lighter', 'light'], ['make it darker', 'dark'], ['Make the photo darker', 'dark'], ['lighten it', 'light'], ['brighter please', 'colour'], ['put it on a map', 'map'], ['remove the map and make it lighter', 'light']]) {
    const r = maker.plainRecipe(words, ctx, base);
    assert.equal(r.look, look, words);
    assert.deepEqual(r.blocks, base.blocks, words);
  }
});
test('a change that says nothing about the look keeps it', () => {
  assert.equal(maker.lookAsked('add the weather'), null);
  assert.equal(maker.plainRecipe('add the weather', ctx, { ...base, look: 'map' }).look, 'map');
});
