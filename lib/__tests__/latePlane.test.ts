import test from 'node:test';
import assert from 'node:assert/strict';
// @ts-ignore node --test reads the .ts file directly
import { lateBefore, planeTooFar, roughly, startsAt, turnMin, wallMs } from '../latePlane.ts';

const BKK = { lat: 13.69, lng: 100.75 }, now = Date.parse('2027-01-01T04:00:00Z'), M = 60_000;
/** over Hong Kong, 1,700 km away, flying to Bangkok */
const seen = { lat: 22.3, lng: 114.2, altM: 11000, kmh: 860, track: 238, ground: false, at: now };
const leg = { flight: 'BR 67', from: 'BKK', to: 'LHR', due: Date.parse('2027-01-01T05:50:00Z'), dep: Date.parse('2027-01-01T05:50:00Z'), km: 2480, type: 'B77W' };
const board = (d: string, more: object = {}) => ({ code: 'TPE', by: 'a', url: 'https://a', zone: 'Asia/Taipei', at: now, A: [], D: [], late: [{ f: 'BR67', to: 'BKK', s: '2027-01-01T08:05', d, ...more }] });

test('a plane two hours away can not leave in an hour', () => {
  const late = planeTooFar(seen, BKK, now + 60 * M, now, 'B789')!;
  assert.ok(late > 120 && late < 145, String(late));
  assert.equal(planeTooFar(seen, BKK, now + 4 * 60 * M, now, 'B789'), null); // plenty of time
});
test('nothing is said when it is here, going somewhere else, long unheard, or hopelessly far', () => {
  assert.equal(planeTooFar({ ...seen, ...BKK, ground: true }, BKK, now + 20 * M, now), null);
  assert.equal(planeTooFar({ ...seen, track: 60 }, BKK, now + 60 * M, now), null);
  assert.equal(planeTooFar({ ...seen, at: now - 20 * M }, BKK, now + 60 * M, now), null);
  assert.equal(planeTooFar({ ...seen, lat: 51.5, lng: 0, track: 75 }, BKK, now + 60 * M, now), null);
});
test('on the ground at another airport it still has to fly here', () => {
  const late = planeTooFar({ ...seen, ground: true, track: null }, BKK, now + 60 * M, now, 'A320')!;
  assert.ok(late > 110 && late < 140, String(late));
});
test('Taipei to London by Bangkok: a late start is carried on, less the spare time at the stop', () => {
  const x = lateBefore(board('2027-01-01T10:20'), leg)!;
  assert.deepEqual([x.code, x.by], ['TPE', 120]);
  assert.ok(x.late > 35 && x.late < 70, String(x.late));
  assert.equal(lateBefore(board('2027-01-01T10:20'), { ...leg, dep: leg.due + 120 * M }), null); // the airline has said so already
});
test('a small delay, another day, another flight or a cancelled one says nothing', () => {
  assert.equal(lateBefore(board('2027-01-01T08:25'), leg), null);
  assert.equal(lateBefore(board('2027-01-01T10:20'), { ...leg, due: leg.due + 86_400_000, dep: leg.dep + 86_400_000 }), null);
  assert.equal(lateBefore(board('2027-01-01T10:20'), { ...leg, flight: 'BR68' }), null);
  assert.equal(lateBefore(board('2027-01-01T10:20', { x: 1 }), leg), null);
  assert.equal(lateBefore(board('2027-01-01T10:20', { to: 'NRT' }), leg), null);
});
test('sizes, clocks and rough minutes', () => {
  assert.deepEqual(['B789', 'A359', '77W', 'A320', 'A21N', 'B738', '32N', 'E190', '', 'zz'].map(turnMin), [60, 60, 60, 30, 30, 30, 30, 30, 40, 40]);
  assert.equal(new Date(wallMs('2027-01-01T08:05', 'Asia/Taipei')).toISOString(), '2027-01-01T00:05:00.000Z');
  assert.equal(new Date(wallMs('2027-07-01T08:05', 'Europe/Oslo')).toISOString(), '2027-07-01T06:05:00.000Z');
  assert.deepEqual([17, 28, 44, 97].map(roughly), [15, 30, 40, 100]);
  assert.deepEqual([startsAt('BR67', 'BKK'), startsAt('BR67', 'TPE'), startsAt('BA15', 'SIN')], [['TPE'], [], []]);
});
