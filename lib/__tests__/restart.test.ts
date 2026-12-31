import test from 'node:test';
import assert from 'node:assert/strict';
// @ts-ignore node --test reads the .ts file directly
import { isClearing, onClearing, restartInto } from '../restart.ts';

test('the pages are down before the restart, and come back when it fails', async () => {
  const seen: boolean[] = [];
  const stop = onClearing(() => seen.push(isClearing()));
  let downThen = false, asked = 0;
  const failing = async () => { asked++; downThen = isClearing(); throw new Error('no'); };
  const first = restartInto(failing, 5);
  await restartInto(failing, 5); // a second tap does nothing
  await assert.rejects(first);
  stop();
  assert.equal(asked, 1);
  assert.equal(downThen, true);
  assert.deepEqual(seen, [true, false]);
});
