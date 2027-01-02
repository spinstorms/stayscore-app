import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

test('no part of the Lock Screen card is covered by a mask: on a real phone it hid the plane line (1.9.4, 1 Jan 2027)', () => {
  const src = readFileSync(new URL('../../targets/widgets/StayOddsLiveActivity.swift', import.meta.url), 'utf8');
  assert.equal(/\.mask\b/.test(src), false);
});
