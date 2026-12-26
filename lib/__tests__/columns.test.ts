import assert from 'node:assert/strict';
import test from 'node:test';
// @ts-ignore node's test runner needs the .ts extension
import { angleMoved, bestSplit, hingeWait, pickSlot } from '../columns.ts';

test('two columns end as level as they can and the first card stays on the left', () => {
  const h = { look: 260, guests: 760, take: 300, glance: 230, know: 410 };
  const right = bestSplit(Object.keys(h), h, 14, ['guests', 'glance']);
  const sum = (ks: string[]) => ks.reduce((a, k) => a + h[k as keyof typeof h] + 14, 0);
  const left = Object.keys(h).filter((k) => !right.includes(k));
  assert.ok(!right.includes('look'));
  assert.ok(Math.abs(sum(left) - sum(right)) < 150);
});

test('a split that is already about level is left alone', () => {
  assert.deepEqual(bestSplit(['a', 'b', 'c'], { a: 300, b: 200, c: 110 }, 0, ['b', 'c']), ['b', 'c']);
  assert.deepEqual(bestSplit(['a'], { a: 300 }, 14, []), []);
});

test('a card that belongs beside the first one stays on the right', () => {
  const h = { when: 580, dates: 260, ask: 330, scout: 300, rank: 280 };
  const right = bestSplit(Object.keys(h), h, 14, ['ask'], 'dates');
  assert.ok(right.includes('dates') && !right.includes('when'));
});

test('a hotel is never compared with itself', () => {
  const two = { a: 'x', b: 'y', c: null };
  assert.deepEqual(pickSlot(two, 'B', 'z'), { a: 'x', b: 'z', c: null });
  assert.deepEqual(pickSlot(two, 'B', 'x'), { a: 'y', b: 'x', c: null });
  assert.deepEqual(pickSlot(two, 'C', 'x'), two);
  assert.deepEqual(pickSlot({ a: 'x', b: 'y', c: 'z' }, 'A', 'z'), { a: 'z', b: 'y', c: 'x' });
  assert.deepEqual(pickSlot(two, 'A', 'x'), two);
});

test('the first hinge change shows at once, a wobble waits for the phone to settle', () => {
  assert.equal(hingeWait(60000), 0);
  assert.ok(hingeWait(150) > 0);
});

test('a phone held still redraws nothing', () => {
  assert.equal(angleMoved(120, 120.4), false);
  assert.equal(angleMoved(120, 120), false);
  assert.equal(angleMoved(120, 121.2), true);
  assert.equal(angleMoved(null, 120), true);
  assert.equal(angleMoved(null, null), false);
});
