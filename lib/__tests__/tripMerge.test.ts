import assert from 'node:assert/strict';
import { test } from 'node:test';
// @ts-ignore node's test runner needs the .ts extension
import { asTrip, contentKey, makeBase, mergeLists, mergePlans, mergeSides, mergeTripCopies, takeTheirs } from '../tripMerge.ts';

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

const was = { nightsByHotel: { x: 2 }, legsByPair: { 'x>y': { carrier: 'PG 1', seat: '1A' } }, arrivalLeg: { carrier: 'BA 9' } };
test('two people each add something: both stay', () => {
  const r = mergePlans(was, { ...was, departureLeg: { carrier: 'TG 910' } }, { ...was, nightsByHotel: { x: 2, y: 3 } }) as never as { nightsByHotel: unknown; departureLeg: unknown };
  assert.deepEqual([r.nightsByHotel, r.departureLeg], [{ x: 2, y: 3 }, { carrier: 'TG 910' }]);
});
test('a flight one of them deleted stays deleted while the other adds one', () => {
  const r = mergePlans(was, { ...was, arrivalLeg: undefined }, { ...was, departureLeg: { carrier: 'TG 910' } }) as never as { arrivalLeg?: unknown; departureLeg: unknown };
  assert.deepEqual([r.arrivalLeg, r.departureLeg], [undefined, { carrier: 'TG 910' }]);
});
test('two changes to the same flight are never mixed into one', () => {
  const r = mergePlans(was, { ...was, legsByPair: { 'x>y': { carrier: 'PG 1', seat: '2B' } } }, { ...was, legsByPair: { 'x>y': { carrier: 'TG 5' } } }) as never as { legsByPair: unknown };
  assert.deepEqual(r.legsByPair, { 'x>y': { carrier: 'PG 1', seat: '2B' } });
});
test('with nothing known about before, nothing is dropped', () => assert.deepEqual(mergePlans(undefined, { arrivalLeg: 1 }, { departureLeg: 2 }), { arrivalLeg: 1, departureLeg: 2 }));
test('a saved hotel taken off stays off', () => {
  assert.deepEqual(mergeLists(['h1', 'h9'], ['h1'], ['h1', 'h9', 'h2']), ['h1', 'h2']);
  assert.deepEqual(mergeLists(undefined, ['h1'], ['h9']), ['h1', 'h9']);
});
test('a flight somebody made into a trip stays a trip', () => {
  const f = { ...(T('a', 'F', []) as object), flightOnly: true } as never, t = T('a', 'F', []);
  assert.equal(mergeTripCopies(undefined, f, t).flightOnly, undefined);
  assert.equal(mergeTripCopies(f, t, f).flightOnly, undefined);
  assert.equal(mergeTripCopies(f, f, f).flightOnly, true);
  assert.equal(asTrip(f).flightOnly, undefined);
});
