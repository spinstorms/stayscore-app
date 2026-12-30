import assert from 'node:assert/strict';
import { test } from 'node:test';
// @ts-ignore run by node, which needs the .ts
import { gateSeen } from '../gateSeenList.ts';

test('a changed gate remembers the one before, a gate put back forgets it', () => {
  const now = 1e12;
  const a = gateSeen({}, 'AM8', 'B42', now);
  assert.equal(a.AM8.was, undefined);
  const b = gateSeen(a, 'AM8', 'C61', now);
  assert.equal(b.AM8.was, 'B42');
  assert.equal(gateSeen(b, 'AM8', 'C61', now).AM8.was, 'B42');
  const c = gateSeen(b, 'AM8', 'B42', now);
  assert.equal(c.AM8.gate, 'B42');
  assert.equal(gateSeen({ OLD: { gate: '1', at: now - 3 * 86400000 } }, 'AM8', 'B42', now).OLD, undefined);
});
