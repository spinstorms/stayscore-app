import assert from 'node:assert/strict';
import { test } from 'node:test';
// @ts-ignore: plain JavaScript, loads the app's files as the phone does
import { load } from './helpers/appModules.mjs';

const a = load('airportMapShape');
// a small made-up airport: two terminals, each with a gate 5, and floors that the signs call one higher
const file = {
  v: 1, code: 'ZZZ', link: 'https://example.com/map', floors: { 0: '1', 1: '2' }, names: ['Terminal 1', 'Terminal 2'], tabs: [['Terminal 1', [0]], ['Terminal 2', [1]]],
  h: [[0, [0, 0, 100, 0, 0, 50, -100, 0]], [1, [300, 0, 100, 0, 0, 50, -100, 0]]], a: [],
  g: [['5', 10, 5, 0], ['C13/14', 60, 5, 0], ['5', 310, 5, 1], ['B4', 390, 5, 1]],
  p: [['f', 'Café One', 20, 25, 0, [1]], ['f', 'Noodles', 150, 25, 0, [1]], ['w', '', 60, 25, 0, [0]], ['p', 'Books', 330, 25, 1, [0, 1]]],
  r: [['f', [15, 20, 10, 0, 0, 10, -10, 0], [1]], ['', [55, 20, 10, 0, 0, 10, -10, 0], [0]]],
};
const m = a.readAirportMap(file);

test('a file is read, and anything else is refused', () => {
  assert.deepEqual(m.halls[1].rings[0], [300, 0, 400, 0, 400, 50, 300, 50]);
  assert.deepEqual(m.box, [0, 0, 400, 50]);
  assert.equal(a.readAirportMap({ v: 2 }), null);
  assert.equal(a.readAirportMap('<html>'), null);
  assert.equal(a.readAirportMap({ ...file, link: 'javascript:1' }).link, undefined);
});

test('a gate is found however it is written, and never guessed', () => {
  assert.equal(a.findGates(m, 'b04')[0].name, 'B4');
  assert.equal(a.findGates(m, 'Gate B4')[0].name, 'B4');
  assert.equal(a.findGates(m, 'C14')[0].name, 'C13/14');
  assert.equal(a.findGates(m, 'C1').length, 0);
  assert.equal(a.findGates(m, '').length, 0);
  // two terminals, one number: both, until the terminal is known
  assert.equal(a.findGates(m, '5').length, 2);
  assert.deepEqual(a.findGates(m, '5', 'T2').map((g: { hall: number }) => g.hall), [1]);
  assert.deepEqual(a.findGates(m, '5', 'Terminal 1').map((g: { hall: number }) => g.hall), [0]);
});

test('typing finds gates first, then names, without accents', () => {
  assert.equal(a.searchMap(m, 'cafe')[0].name, 'Café One');
  assert.equal(a.searchMap(m, 'c')[0].name, 'C13/14');
  assert.equal(a.searchMap(m, 'zzzz').length, 0);
});

test('floors: the one with the most, named as on the signs', () => {
  assert.equal(a.bestFloor(m, ['f']), 1);
  assert.equal(a.bestFloor(m, ['l']), null);
  assert.equal(a.floorSign(m, 1), '2');
  assert.equal(a.floorSign({ ...m, signs: null }, 1), '+1');
  assert.equal(a.onFloor({ floors: [] }, 3), true);
});

test('the picture keeps the airport clear of the card, and draws one floor', () => {
  const cam = a.fitBox(m.box, 400, 800, { top: 100, bottom: 200, left: 0, right: 0 });
  assert.equal(cam.s, 1);
  assert.equal((25 - cam.y) * cam.s + 400, 350); // the middle of what is left open
  const paint = { ground: '#1', apron: '#2', hall: '#3', edge: '#4', room: 'ROOM', food: 'FOOD', shop: '#7', lounge: '#8', toilets: '#9', check: '#a' };
  const one = a.drawMap(m, cam, 400, 800, 1, paint);
  assert.ok(one.includes('FOOD') && !one.includes('ROOM'));
  assert.ok(!/NaN|undefined|Infinity/.test(one));
});

test('no two labels touch, and what does not fit is a dot', () => {
  const cam = { x: 200, y: 25, s: 0.4 };
  const got = a.placeLabels(m, cam, 400, 800, 1, 'f', []);
  assert.deepEqual(got.map((l: { as: string }) => l.as).sort(), ['dot', 'name']);
  assert.equal(a.spotAt(m, 21, 26, 1, 'f', 10).name, 'Café One');
  assert.equal(a.spotAt(m, 61, 26, 1, 'f', 3), null); // the toilets are on the other floor
});

test('Bali: the domestic and the international hall both have a gate 2, and flight news says D or I', () => {
  const b = a.readAirportMap({ ...file, names: ['Domestic Terminal', 'International Terminal'], g: [['2', 10, 5, 0], ['2', 310, 5, 1], ['1A/1B', 330, 5, 1]] });
  const halls = (t?: string) => a.findGates(b, '2', t).map((g: { hall: number }) => g.hall);
  assert.deepEqual(halls('I'), [1]);
  assert.deepEqual(halls('International'), [1]);
  assert.deepEqual(halls('D'), [0]);
  assert.deepEqual(halls('Domestic Terminal'), [0]);
  assert.equal(halls().length, 2);
  assert.equal(halls('T1').length, 2);
  assert.equal(a.findGates(b, '1B', 'I').length, 1);
});
