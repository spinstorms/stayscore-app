import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
// @ts-ignore the test loader is plain JavaScript
import { load } from './helpers/appModules.mjs';

const { airportByCode } = load('airports') as typeof import('../airports');
const LIST = JSON.parse(readFileSync(new URL('../bigAirlines.json', import.meta.url), 'utf8')) as import('../airlineRoutes').BigAirline[];

test('every airline has main airports, routes, planes and its own line', () => {
  assert.equal(LIST.length, 69);
  assert.deepEqual(['oneworld', 'SkyTeam', 'Star Alliance'].map((g) => LIST.filter((a) => a.alliance === g).length), [16, 18, 25]);
  for (const a of LIST) {
    assert.match(a.line, /^#[0-9A-F]{6}$/i, a.code);
    assert.ok(Object.values(a.hubs).join(' ').split(' ').length > 15, a.code);
  }
});
test('the 30 biggest come first, with their planes', () => {
  for (const a of LIST.slice(0, 30)) assert.ok(a.fleet!.length > 2, a.code);
  assert.ok(LIST.slice(0, 30).filter((a) => a.planes).length >= 26);
});
test('no route is drawn to an airport we cannot place, or twice', () => {
  const lost = new Set<string>();
  for (const a of LIST) {
    const seen = new Set<string>();
    for (const [h, to] of Object.entries(a.hubs)) for (const c of to.split(' ').filter(Boolean)) {
      for (const x of [h, c]) if (!airportByCode(x)) lost.add(x);
      const k = [h, c].sort().join('-');
      assert.ok(!seen.has(k), `${a.code} ${k}`);
      seen.add(k);
    }
  }
  assert.deepEqual([...lost], []);
});
test('known routes are there', () => {
  const to = (c: string, h: string) => LIST.find((a) => a.code === c)!.hubs[h].split(' ');
  assert.ok(to('BA', 'LHR').includes('JFK') && to('SQ', 'SIN').includes('LHR') && to('DL', 'ATL').includes('LHR') && to('QF', 'PER').includes('LHR'));
});

test('insights come out of the routes', () => {
  const { airlineInsights, airportFacts, boardInsights, worldInsights } = load('flightInsights') as typeof import('../flightInsights');
  const w = worldInsights(Date.parse('2027-01-02'));
  assert.deepEqual(w.find((i) => i.k === 'longest')!.way, ['SIN', 'JFK']);
  assert.equal(w.find((i) => i.k === 'countries')!.airline, 'TK');
  assert.ok(!worldInsights(Date.parse('2028-01-01')).some((i) => i.k === 'coming'));
  for (const a of LIST) assert.ok(airlineInsights(a).every((i) => i.n && i.n !== 'NaN'), a.code);
  assert.deepEqual(airlineInsights(LIST.find((a) => a.code === 'QF')!)[0].way, ['PER', 'LHR']);
  const lhr = airportFacts('LHR');
  assert.ok(lhr.airlines > 40 && lhr.places > 150 && lhr.far!.to === 'PER');
  assert.deepEqual(airportFacts('ZZZ'), { places: 0, airlines: 0, far: null, ways: [], who: [] });
  const row = (to: string, h: string) => ({ f: 'X1', to, s: `2027-01-02T${h}:00` });
  assert.deepEqual(boardInsights('OSL', ['07', '07', '07', '09'].flatMap((h) => [row('ARN', h), row('CPH', h)]).concat(row('BKK', '10'))).map((i) => [i.k, i.at ?? i.n]), [['farthest', 'BKK'], ['most', 'ARN'], ['hour', '07:00']]);
  assert.deepEqual(boardInsights('OSL', []), []);
});
