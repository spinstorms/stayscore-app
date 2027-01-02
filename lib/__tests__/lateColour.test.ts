import assert from 'node:assert/strict';
import test from 'node:test';
// @ts-ignore node runs the .ts file itself
import { lateForColour, landsLateBy } from '../lateColour.ts';

test('left on time, lands 19 minutes late: amber in the air, green before (FR 9887, 1 Jan 2027)', () => {
  const lt = { delayMin: 0, arriveLocal: '00:24 +1d', arriveWas: '00:05', liveKnown: true };
  assert.equal(lateForColour(lt, true), 19);
  assert.equal(lateForColour(lt, false), 0);
});
test('over midnight, early, made up, and nothing known', () => {
  assert.equal(landsLateBy({ arriveLocal: '00:14 +1d', arriveWas: '23:55', liveKnown: true }), 19);
  assert.equal(landsLateBy({ arriveLocal: '23:55', arriveWas: '00:05', liveKnown: true }), 0);
  assert.equal(landsLateBy({ delayMin: 18, arriveLocal: '10:00', liveKnown: true }), 0);
  assert.equal(landsLateBy({ delayMin: 50, arriveLocal: '10:00' }), 50);
  assert.equal(landsLateBy({ delayMin: 20 }), 20);
});
