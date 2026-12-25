import assert from 'node:assert/strict';
import { test } from 'node:test';
// @ts-ignore
import { plusIcon, plusLocked, readPass, readPlusFlags } from '../flightPlusRules.ts';

const item = { id: 'plus.year', price: '£9.99' };
const base = { on: true, owned: false, products: [item], freeFlights: 2, used: ['BA1|2026-01-01', 'BA2|2026-01-02'] };

test('off, missing or odd settings never lock', () => {
  for (const j of [null, {}, { flightPlus: null }, { flightPlus: { on: 'true', ios: ['a'] } }, { flightPlus: { on: true } }, { flightPlus: { on: true, ios: [] } }, { flightPlus: { on: false, ios: ['a'] } }]) assert.equal(readPlusFlags(j, 'ios').on, false);
});
test('each phone reads its own products', () => {
  const j = { flightPlus: { on: true, ios: ['a'], android: ['b'], freeFlights: 3 } };
  assert.deepEqual(readPlusFlags(j, 'ios'), { on: true, ids: ['a'], freeFlights: 3, iconPreview: [] });
  assert.deepEqual(readPlusFlags(j, 'android'), { on: true, ids: ['b'], freeFlights: 3, iconPreview: [] });
});
test('locks only a new flight once the free ones are used', () => {
  assert.equal(plusLocked(base, 'BA3|2026-01-03'), true);
  assert.equal(plusLocked(base, 'BA2|2026-01-02'), false);
  assert.equal(plusLocked({ ...base, used: ['BA1|2026-01-01'] }, 'BA3|2026-01-03'), false);
});
test('never locks a buyer, when the store has nothing to sell, or when off', () => {
  assert.equal(plusLocked({ ...base, owned: true }, 'BA3|2026-01-03'), false);
  assert.equal(plusLocked({ ...base, products: [] }, 'BA3|2026-01-03'), false);
  assert.equal(plusLocked({ ...base, on: false }, 'BA3|2026-01-03'), false);
});
test('paid icons: hidden until on sale, then locked, open for buyers and on test versions', () => {
  const off = { on: false, owned: false, products: [], iconPreview: false };
  assert.equal(plusIcon(off), 'hidden');
  assert.equal(plusIcon({ ...off, on: true }), 'hidden');
  assert.equal(plusIcon({ ...off, on: true, products: [item] }), 'locked');
  assert.equal(plusIcon({ ...off, owned: true }), 'open');
  assert.equal(plusIcon({ ...off, iconPreview: true }), 'open');
  assert.deepEqual(readPlusFlags({ icons: { preview: ['1.7.0'] } }, 'ios').iconPreview, ['1.7.0']);
});

test('a pass is only what the server gave', () => {
  assert.deepEqual(readPass('{"ok":true,"pass":"1.a","until":5}'), { pass: '1.a', until: 5 });
  for (const x of [null, '', 'x', '{"ok":false,"reason":"not_bought"}', '{"pass":"a"}', '{"ok":false,"pass":"a","until":5}']) assert.equal(readPass(x), null);
});
