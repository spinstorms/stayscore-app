import assert from 'node:assert/strict';
import { test } from 'node:test';
// @ts-ignore node's test runner needs the .ts extension
import { baseOf, mergeList, print, readPassportDoc, sameList } from '../passportSync.ts';

type F = { id: string; seat?: string };
const a: F = { id: 'a' }, b: F = { id: 'b' }, c: F = { id: 'c' };
const ids = (l: F[]) => l.map((x) => x.id).sort().join('');

test('two devices that never met keep everything', () => {
  assert.equal(ids(mergeList([a, b], [b, c], {})), 'abc');
  assert.equal(ids(mergeList([], [a, b], {})), 'ab');
});
test('a flight deleted on either side goes, a new one stays', () => {
  const base = baseOf([a, b]);
  assert.equal(ids(mergeList([a], [a, b, c], base)), 'ac');
  assert.equal(ids(mergeList([a, b, c], [a], base)), 'ac');
});
test('the side that changed wins, this device when both did', () => {
  const base = baseOf([a]);
  assert.equal(mergeList([a], [{ ...a, seat: '1A' }], base)[0].seat, '1A');
  assert.equal(mergeList([{ ...a, seat: '2B' }], [a], base)[0].seat, '2B');
  assert.equal(mergeList([{ ...a, seat: '2B' }], [{ ...a, seat: '1A' }], base)[0].seat, '2B');
});
test('the order of fields and rows is not a change', () => {
  assert.equal(print({ id: 'a', x: 1, y: [1, { p: 1, q: 2 }] }), print({ y: [1, { q: 2, p: 1 }], x: 1, id: 'a', z: undefined }));
  assert.ok(sameList([a, b], [b, a]));
  assert.ok(!sameList([a, b], [a]));
});
test('reading the server copy', () => {
  assert.equal(readPassportDoc(null), null);
  assert.equal(readPassportDoc({ trips: [] }), null);
  assert.equal(readPassportDoc({ v: 1, off: true })?.off, true);
  assert.equal(readPassportDoc({ v: 1, flights: [a, null, { x: 1 }], places: [] })?.flights.length, 1);
});
