import assert from 'node:assert/strict';
import { test } from 'node:test';
// @ts-ignore node's test runner needs the .ts extension
import { contentKey, makeBase, mergeSides, takeTheirs } from '../tripMerge.ts';

const T = (id: string, name: string, hotelIds: string[]) => ({ id, name, hotelIds, createdAt: 1 }) as never;
const one = (name: string, hotels: string[], plan: unknown = null) => ({ trips: [T('a', name, hotels)], meta: plan ? { a: plan } : {} }) as never;
const base = makeBase([T('a', 'Old', ['x', 'y'])], { a: { n: 1 } });

test('field order does not count as a change', () => assert.equal(contentKey({ a: 1, b: { c: 2, d: 3 } }), contentKey({ b: { d: 3, c: 2 }, a: 1, e: undefined })));
test('the side that changed it wins', () => {
  assert.equal(mergeSides(one('Old', ['x', 'y']), one('New', ['x', 'y']), base).trips[0].name, 'New');
  assert.equal(mergeSides(one('New', ['x', 'y']), one('Old', ['x', 'y']), base).trips[0].name, 'New');
});
test('a hotel taken off on one side stays off', () => assert.deepEqual(mergeSides(one('Old', ['x', 'y']), one('Old', ['x']), base).trips[0].hotelIds, ['x']));
test('both changed: every hotel is kept', () => assert.deepEqual(mergeSides(one('Mine', ['x', 'y', 'm']), one('Theirs', ['x', 'y', 't']), base).trips[0].hotelIds, ['x', 'y', 'm', 't']));
test('the plan follows the side that changed it', () => {
  assert.deepEqual(mergeSides(one('Old', ['x'], { n: 1 }), one('Old', ['x'], { n: 2 }), base).meta.a, { n: 2 });
  assert.deepEqual(mergeSides(one('Old', ['x'], { n: 3 }), one('Old', ['x'], { n: 1 }), base).meta.a, { n: 3 });
});
test('trips only one side has are kept', () => {
  assert.equal(mergeSides({ trips: [T('a', 'A', [])], meta: {} } as never, { trips: [T('b', 'B', [])], meta: {} } as never, {}).trips.length, 2);
});
test('a trip only this phone has is never dropped for the other copy', () => {
  const r = takeTheirs([T('sin', 'London to Singapore', []), T('hnd', 'Mine', [])], [T('hnd', 'Theirs', [])]);
  assert.deepEqual(r.trips.map((t) => t.name).sort(), ['London to Singapore', 'Theirs']);
  assert.equal(r.kept, true);
  assert.equal(takeTheirs([T('hnd', 'Mine', [])], [T('hnd', 'Theirs', [])]).kept, false);
});
