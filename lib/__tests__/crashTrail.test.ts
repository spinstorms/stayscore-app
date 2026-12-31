import assert from 'node:assert/strict';
import { test } from 'node:test';
// @ts-ignore node --test reads the .ts file directly
import { addStep, pageName, suddenEnd, trailText, type Step } from '../crashTrail.ts';

test('a page is its kind, never which hotel or trip', () => {
  assert.equal(pageName(['(tabs)', '(explore)', 'hotel', '[id]']), 'hotel/[id]');
  assert.equal(pageName(['(tabs)', '(home)']), 'home');
});
test('the trail keeps the last steps with their time', () => {
  let l: Step[] = [];
  for (let n = 0; n < 40; n += 1) l = addStep(l, `p${n}`, n * 1000);
  assert.equal(l.length, 14);
  assert.equal(addStep(l, 'p39', 99000), l);
  assert.equal(trailText([{ at: 0, what: 'home' }, { at: 12000, what: 'map' }], 15000), 'home 12s > map 3s');
});
test('only an opening that never reached the background is a sudden end', () => {
  const steps = [{ at: 0, what: 'home' }, { at: 4000, what: 'map' }];
  assert.equal(suddenEnd(null), null);
  assert.equal(suddenEnd('broken'), null);
  assert.equal(suddenEnd(JSON.stringify({ open: false, steps })), null);
  assert.equal(suddenEnd(JSON.stringify({ open: true, steps, mb: 90, version: '1.8.12' })), 'version 1.8.12, 90 MB | home 4s > map 0s');
});
