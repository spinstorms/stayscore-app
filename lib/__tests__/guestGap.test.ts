import assert from 'node:assert/strict';
import { test } from 'node:test';
// @ts-ignore node --test reads the .ts file directly
import { gapSides, guestsOrCritics } from '../guestGap.ts';

test('the higher side is the one named', () => {
  assert.deepEqual(guestsOrCritics(95, 84), { who: 'guests', by: 11 });
  assert.deepEqual(guestsOrCritics(80, 94), { who: 'critics', by: 14 });
  assert.deepEqual(guestsOrCritics(92, 92), { who: 'same', by: 0 });
  assert.equal(guestsOrCritics(94, null), null);
});
test('our stay is compared with guests alone, not guests mixed with critics', () => {
  assert.deepEqual(gapSides({ firstHand: true, ours100: 96, critic100: 79, guest100: 96 }), { left: 96, right: 96 });
  assert.deepEqual(gapSides({ firstHand: false, ours100: null, critic100: 84, guest100: 95 }), { left: 84, right: 95 });
});
