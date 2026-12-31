import assert from 'node:assert/strict';
import { test } from 'node:test';
// @ts-ignore node --test reads the .ts file directly
import { piecesOf } from '../pieces.ts';

test('a long text comes back whole, in pieces no longer than asked', () => {
  const text = 'Hôtel 🏨 ไทย '.repeat(500);
  for (const size of [2, 7, 100, 1e6]) {
    const p = piecesOf(text, size);
    assert.equal(p.join(''), text);
    assert.ok(p.every((x: string) => x.length <= size));
  }
});
test('no piece ends in half a character, which would be lost when saved', () => {
  for (const size of [2, 3, 5]) for (const x of piecesOf('a🏨🏨b🏨', size)) assert.equal(Buffer.from(x, 'utf8').toString('utf8'), x);
});
test('nothing to save is no pieces', () => assert.deepEqual(piecesOf(''), []));
