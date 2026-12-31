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

test('the watch face shows the first block big and the next two under it (Oliver, 31 Dec 2026)', () => {
  const now = Date.now();
  const day = 86400000;
  const w = { id: 'a', name: 'Thailand', title: 'Thailand', look: 'colour', deepLink: 'stayodds://trips', tiles: [{ label: 'Next flight', value: 'TG917 · 21:25', airlineLogoKey: 'airline_tg' }, { label: 'Weather in Bangkok', value: '31° Sunny' }] };
  const go = maker.watchFace({ ...w, hero: { label: 'Leave for the airport', value: '14 days', countdownMs: now + 14 * day } }, now);
  assert.deepEqual([go.big, ...go.lines, go.ground], ['14 days', 'TG917 · 21:25', '31° Sunny', 'teal']);
  const soon = maker.watchFace({ ...w, hero: { label: 'Leave for the airport', value: '17:40', countdownMs: now + 5 * 3600000 } }, now);
  assert.deepEqual([soon.big, soon.lines[0]], ['5:00', 'Leave for the airport']);
  const fly = maker.watchFace({ ...w, tiles: [], hero: { label: 'Next flight', value: 'TG917', detail: 'LHR → BKK · Fri 15 Jan · 21:25', airlineLogoKey: 'airline_tg', countdownMs: now + 14 * day } }, now);
  assert.deepEqual([fly.big, fly.lines[0]], ['21:25', 'TG917 · Fri 15 Jan']);
  const s = maker.watchFace({ ...w, title: 'Capella Bangkok', tiles: [], hero: { label: 'StayOdds', value: '92%', symbol: 'star.fill' } }, now);
  assert.deepEqual([s.big, s.score, s.lines[0], s.ground], ['92%', true, 'Capella Bangkok', 'ours']);
  assert.equal(maker.watchFace({ ...w, tiles: [], look: 'photo' }, now).big, 'Thailand');
});

test('an Android watch shows a made widget as a small line, the big block and two lines (Oliver, 31 Dec 2026)', () => {
  const now = Date.now();
  const day = 86400000;
  const w = { id: 'a', name: 'Thailand', title: 'Thailand', look: 'map', deepLink: 'stayodds://trips', tiles: [{ label: 'Next flight', value: 'TG917 · 21:25', airlineLogoKey: 'airline_tg' }, { label: 'Weather in Bangkok', value: '31° Sunny' }] };
  const go = maker.wearFace({ ...w, hero: { label: 'Leave for the airport', value: '14 days', countdownMs: now + 14 * day } }, now);
  assert.deepEqual([go.top, go.big, ...go.lines, go.photo, go.colour], ['Leave for the airport', '14 days', 'TG917 · 21:25', '31° Sunny', true, null]);
  const none = maker.wearFace({ ...w, look: 'light', tiles: [], title: 'StayOdds', hero: { label: 'Add one in StayOdds', value: 'No trip yet', symbol: 'suitcase' } }, now);
  assert.deepEqual([none.top, none.big, none.lines, none.photo], ['StayOdds', 'No trip yet', ['Add one in StayOdds'], false]);
  const s = maker.wearFace({ ...w, title: 'Capella Bangkok', tiles: [], hero: { label: 'StayOdds', value: '92%', symbol: 'star.fill' } }, now);
  assert.deepEqual([s.big, s.score, s.lines[0], s.colour], ['92%', 92, 'Capella Bangkok', 'score']);
  assert.deepEqual(maker.wearFace({ ...w, tiles: [], look: 'photo' }, now), { top: '', big: 'Thailand', score: null, lines: [], photo: true, colour: null });
});
