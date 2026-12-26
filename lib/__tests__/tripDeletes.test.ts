import assert from 'node:assert/strict';
import { test } from 'node:test';
// @ts-ignore node's test runner needs the .ts extension
import { dropDeleted, isDeleted, mergeDeletes, readDeletes, withoutDeleted } from '../tripDeletes.ts';

test('the last thing that happened to a trip wins', () => {
  assert.equal(isDeleted(mergeDeletes({ a: 100 }, { a: -200 }), 'a'), false);
  assert.equal(isDeleted(mergeDeletes({ a: -200 }, { a: 100 }), 'a'), false);
  assert.equal(isDeleted(mergeDeletes({ a: -200 }, { a: 300 }), 'a'), true);
});
test('only deleted trips go', () => {
  assert.deepEqual(withoutDeleted([{ id: 'a' }, { id: 'b' }, { id: 'c' }], { a: 5, b: -5 }), [{ id: 'b' }, { id: 'c' }]);
  assert.deepEqual(dropDeleted({ a: 1, b: 2 }, { a: 5 }), { b: 2 });
});
test('an older app or a damaged list deletes nothing', () => {
  for (const v of [undefined, null, 'x', [1], { a: 'x' }, { a: NaN }]) assert.deepEqual(readDeletes(v), {});
});
test('the list stays short and keeps the newest', () => {
  const d = mergeDeletes(Object.fromEntries(Array.from({ length: 300 }, (_, i) => [`t${i}`, i + 1])), {});
  assert.equal(Object.keys(d).length, 200);
  assert.equal(isDeleted(d, 't299'), true);
});
