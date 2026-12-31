import assert from 'node:assert/strict';
import { test } from 'node:test';
// @ts-ignore: plain JavaScript, loads the app's files as the phone does
import { load } from './helpers/appModules.mjs';
const { watchFace, wearFace } = load('widgetMaker');
const wx = { label: 'Weather in Cancún', value: '25° Cloudy', symbol: 'cloud.fill' };
const day = { label: 'On your trip', value: 'Day 2 of 4', symbol: 'sun.horizon.fill' };
const made = (x: any) => ({ id: 'x', name: 'x', title: 'Mexico', look: 'dark', hero: wx, tiles: [], rows: [{ title: 'Nima', value: '98%' }], ...x });

test('hotels picked after the big one take their turn under it', () => {
  assert.deepEqual(watchFace(made({ tiles: [day], rowsAt: 0 }), undefined, true).lines, ['Nima 98%', 'On your trip Day 2 of 4']);
  assert.deepEqual(watchFace(made({ tiles: [day], rowsAt: 1 }), undefined, true).lines, ['On your trip Day 2 of 4', 'Nima 98%']);
  assert.deepEqual(watchFace(made({ rowsAt: 0 }), undefined, true).lines, ['Weather in Cancún', 'Nima 98%']);
  assert.ok(wearFace(made({ rowsAt: 0 }), undefined, true).lines.includes('Nima 98%'));
});
test('a watch app from before 1.8.18 is drawn as it is: without them', () => {
  assert.deepEqual(watchFace(made({ tiles: [day], rowsAt: 0 })).lines, ['Weather in Cancún', 'On your trip Day 2 of 4']);
});
test('a trip named after its flight is a countdown to where it lands, and the words still find that trip', () => {
  const { makerSuggestions, plainRecipe } = load('widgetMaker');
  for (const name of ['London to Singapore', 'New York to Singapore']) {
    const ctx = { trips: [{ id: 't1', name, hotels: [] }, { id: 't2', name: 'Thailand', hotels: [] }], hotels: [] };
    assert.equal(makerSuggestions(ctx)[0], 'Countdown to Singapore with the weather there');
    assert.equal(plainRecipe(makerSuggestions(ctx)[0], ctx).subject.tripId, 't1');
  }
});
