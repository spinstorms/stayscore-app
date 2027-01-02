import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
// @ts-ignore the test loader is plain JavaScript
import { load } from './helpers/appModules.mjs';

const { showThenLook, applyLiveTimes } = load('flightStatus') as typeof import('../flightStatus');

test('a landing time set by hand shows before the internet has been tried', async () => {
  const shown: string[] = [];
  let answer: (v: string) => void = () => {};
  // no internet: the look hangs until the connection gives up
  const done = showThenLook(() => 'your 20:58', () => new Promise<string>((ok) => { answer = ok; }), (v) => shown.push(v));
  assert.deepEqual(shown, ['your 20:58']);
  answer('your 20:58, after the look');
  await done;
  assert.deepEqual(shown, ['your 20:58', 'your 20:58, after the look']);
});

test('the flight page redraws that way when a time is set by hand', () => {
  const src = readFileSync(new URL('../flightStatus.ts', import.meta.url), 'utf8');
  const hook = src.slice(src.indexOf('export function useLiveFlight('));
  assert.match(hook, /const told = \(\) => void showThenLook\(\(\) => heldLiveFlight\(carrier, date, ends\)/);
  assert.match(hook, /manualListeners\.add\(told\)/);
  assert.match(hook, /manualListeners\.delete\(told\)/);
  // never the look alone again
  assert.doesNotMatch(hook, /manualListeners\.add\(run\)/);
});

test('the trip page\'s flight box moves with a changed landing time', () => {
  const day = '2027-01-02T';
  const lt = { depart: new Date(`${day}01:00:00Z`), arrive: new Date(`${day}02:53:00Z`), departLocal: '01:00', arriveLocal: '02:53', arriveHHMM: '02:53' };
  const live = { flightStatus: 'scheduled', depart: { scheduled: `${day}01:00`, delay: null }, arrive: { scheduled: `${day}02:53`, estimated: `${day}03:18`, delay: 25, by: 'you' } };
  const out = applyLiveTimes(lt as never, live as never);
  assert.equal(out.arriveLocal, '03:18');
  assert.equal(out.arriveHHMM, '03:18');
});
