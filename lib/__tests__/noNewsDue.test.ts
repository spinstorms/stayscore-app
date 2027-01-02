import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
// @ts-ignore the test loader is plain JavaScript
import { load } from './helpers/appModules.mjs';
import type { LiveFlight } from '../flightStatus';

const { onlyDue } = load('flightFacts') as typeof import('../flightFacts');
const MIN = 60_000;
// Amsterdam 20:25 to London 20:40 (19:25 to 20:40 UTC)
const dep = Date.UTC(2027, 0, 1, 19, 25), arr = Date.UTC(2027, 0, 1, 20, 40);
const live = (flightStatus: string | null, more: Partial<LiveFlight['depart']> = {}, by?: string): LiveFlight => ({
  flightStatus, fetchedAt: new Date(dep - 30 * MIN).toISOString(),
  depart: { terminal: null, gate: null, delay: null, scheduled: '2027-01-01T20:25', estimated: null, actual: null, ...more },
  arrive: { terminal: null, gate: null, baggage: null, delay: null, scheduled: '2027-01-01T20:40', estimated: null, ...(by ? { by } : {}) },
});
const due = (l: LiveFlight | null, now: number, said: 'ground' | 'up' | null = null) => onlyDue(l, 'AMS', 'LHR', dep, arr, now, said);

test('no news after its leaving time: due to land, as on the Lock Screen card and the widgets', () => {
  assert.equal(due(null, dep + 20 * MIN), true);
  // looked up before it left, and nothing since
  assert.equal(due(live('scheduled'), dep + 20 * MIN), true);
  // a landing time you set yourself is not news that it left
  assert.equal(due(live(null, {}, 'you'), dep + 20 * MIN), true);
});
test('with news it is in the air', () => {
  assert.equal(due(live('active'), dep + 20 * MIN), false);
  assert.equal(due(live('scheduled', { runway: '2027-01-01T20:31' }), dep + 20 * MIN), false);
  assert.equal(due(live('scheduled', { actual: '2027-01-01T20:27' }), dep + 20 * MIN), false);
  // the plane itself was heard up
  assert.equal(due(null, dep + 20 * MIN, 'up'), false);
});
test('before it leaves, and from its landing time, it is not "due"', () => {
  assert.equal(due(null, dep - MIN), false);
  assert.equal(due(null, arr), false);
  assert.equal(due(live('landed'), dep + 20 * MIN), false);
  assert.equal(due(live('cancelled'), dep + 20 * MIN), false);
});

test('the app pages use the words that are already translated', () => {
  const dict = JSON.parse(readFileSync(new URL('../i18n-dict.json', import.meta.url), 'utf8'));
  assert.ok(dict['Due to land {time}']?.fr);
  const page = readFileSync(new URL('../../components/FlightsScreen.tsx', import.meta.url), 'utf8');
  // the big words, the line under them and the list all go by dueOf
  assert.match(page, /const due = !cancelled && dueOf\(item, stage, now, live\);\n\s*const bigWord = due \? t\('Due to land \{time\}'/);
  assert.match(page, /if \(stage === 'air'\) return dueAt \? t\('Due to land \{time\}', \{ time: dueAt \}\) : 'In the air';/);
  assert.match(page, /const u = until\(f, now, stage, due\);/);
  for (const f of ['WideHome.tsx', 'trips/FlightBox.tsx', 'trips/TripFlightCard.tsx', 'trips/NextUpBlock.tsx', 'TentFlightView.native.tsx']) {
    const src = readFileSync(new URL(`../../components/${f}`, import.meta.url), 'utf8');
    assert.match(src, /legOnlyDue\(live, /, f);
    assert.match(src, /t\('Due to land \{time\}'/, f);
  }
  const at = (f: string) => readFileSync(new URL(`../../components/${f}`, import.meta.url), 'utf8');
  assert.match(at('WideHome.tsx'), /k: neverHeard \? t\('DEPARTS'\) : t\('TOOK OFF'\)/);
  assert.match(at('FlightPassCard.tsx'), /legOnlyDue\(liveData, .*\? 'SCHEDULED' : 'IN THE AIR'/);
  assert.match(at('TripRouteMap.native.tsx'), /&& !legOnlyDue\(cachedLiveFlight\(.*\? 'In the air'/);
});
