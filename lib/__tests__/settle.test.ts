import { readFileSync } from 'node:fs';
import test from 'node:test';
import assert from 'node:assert/strict';
// @ts-ignore node --test reads the .ts file directly
import { settle } from '../settle.ts';

const wait = (ms: number) => new Promise((r) => { setTimeout(r, ms); });

test('a page sliding in tells its safe area once, not on every frame', async () => {
  const told: string[] = [];
  const s = settle((a, b) => told.push(`${a}/${b}`), 30);
  // the real numbers of iOS 27.3 opening the map (1 Jan 2027), shortened
  for (let i = 0; i < 120; i++) {
    s.next(116 - 30 * Math.exp(-i / 8), 83 - 0.1 * Math.abs(Math.sin(i / 5)));
    if (i % 10 === 0) await wait(1);
  }
  await wait(60);
  assert.deepEqual(told, ['116/83']);
  s.next(116.0004, 82.9996);
  await wait(50);
  assert.deepEqual(told, ['116/83']);
  s.next(62, 34);
  await wait(50);
  assert.deepEqual(told, ['116/83', '62/34']);
  s.next(10, 10);
  s.stop();
  await wait(50);
  assert.equal(told.length, 2);
});

test('the probe on the map keeps no state of its own', () => {
  const src = readFileSync(new URL('../../components/map/MapKitSafeProbe.tsx', import.meta.url), 'utf8');
  assert.match(src, /SafeAreaListener/);
  assert.doesNotMatch(src, /<SafeAreaProvider|useSafeAreaInsets\(|useState/);
});
