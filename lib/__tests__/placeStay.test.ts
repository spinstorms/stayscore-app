import assert from 'node:assert/strict';
import { test } from 'node:test';
// @ts-ignore node's test runner needs the .ts extension
import { placeStay } from '../placeStay.ts';

const S = (id: string, checkIn: string, checkOut: string) => ({ id, checkIn, checkOut });
/** what the planner then shows, worked out as computeTripSchedule does */
const show = (r: ReturnType<typeof placeStay>) => {
  let c = Date.parse(`${r!.startDate}T00:00:00Z`);
  return r!.order.map((id: string) => {
    const a = new Date(c).toISOString().slice(5, 10);
    c += r!.nights[id] * 86400000;
    return `${id} ${a} ${new Date(c).toISOString().slice(5, 10)}`;
  });
};
const two = [S('nima', '2026-12-30', '2026-12-31'), S('regis', '2026-12-31', '2027-01-03')];
const three = [S('a', '2027-02-01', '2027-02-04'), S('b', '2027-02-04', '2027-02-06'), S('c', '2027-02-06', '2027-02-09')];

test('the picked dates are always the ones shown', () => {
  for (const s of three) for (let i = 1; i < 14; i++) for (let n = 1; n < 6; n++) {
    const d = (k: number) => new Date(Date.UTC(2027, 0, 28 + k)).toISOString().slice(0, 10);
    const r = placeStay(three, s.id, d(i), d(i + n));
    assert.ok(show(r).includes(`${s.id} ${d(i).slice(5)} ${d(i + n).slice(5)}`), `${s.id} ${d(i)} ${n}: ${show(r)}`);
    assert.equal(new Set(r!.order).size, 3);
  }
});
test('a longer first stay moves the next along', () => assert.deepEqual(show(placeStay(two, 'nima', '2026-12-30', '2027-01-01')), ['nima 12-30 01-01', 'regis 01-01 01-04']));
test('a later start makes the hotel before run on, and says so', () => {
  const r = placeStay(two, 'regis', '2027-01-02', '2027-01-05');
  assert.deepEqual(show(r), ['nima 12-30 01-02', 'regis 01-02 01-05']);
  assert.deepEqual(r!.before, { id: 'nima', checkOut: '2027-01-02' });
});
test('moved before the first, it becomes the first', () => assert.deepEqual(show(placeStay(two, 'regis', '2026-12-28', '2026-12-30')), ['regis 12-28 12-30', 'nima 12-30 12-31']));
test('the first moved past the second goes after it', () => assert.deepEqual(show(placeStay(two, 'nima', '2027-01-03', '2027-01-04')), ['regis 12-31 01-03', 'nima 01-03 01-04']));
test('a trip with one hotel simply moves', () => assert.deepEqual(show(placeStay([two[0]], 'nima', '2027-03-01', '2027-03-04')), ['nima 03-01 03-04']));
test('no dates, no change', () => assert.equal(placeStay(two, 'nima', '2027-01-04', '2027-01-04'), null));
