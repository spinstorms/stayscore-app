import assert from 'node:assert/strict';
import { test } from 'node:test';
// @ts-ignore loads the app's own files as the phone does
import { load } from './helpers/appModules.mjs';

const { gapsFromDates, gapsForNights } = load('tripGaps') as typeof import('../tripGaps');
const { computeTripSchedule, chainLegs } = load('tripExport') as typeof import('../tripExport');
const { tripStopDates } = load('packing') as typeof import('../packing');
const { placeStay } = load('placeStay') as typeof import('../placeStay');

const H = (id: string) => ({ id, name: id }) as never;
const days = (m: { startDate: string; nightsByHotel: Record<string, number>; gapBefore?: Record<string, number> }, ids: string[]) =>
  computeTripSchedule(m.startDate, ids.map(H), m.nightsByHotel, {}, undefined, 'GBP', undefined, m.gapBefore).map((s) => `${s.hotel.id} ${s.checkIn.slice(5)} ${s.checkOut.slice(5)}`);

const booked = { a: '2027-01-02', b: '2027-01-10', c: '2027-01-14' };
const m = { startDate: '2027-01-02', nightsByHotel: { a: 3, b: 4, c: 2 } };
const gapBefore = gapsFromDates(['a', 'b', 'c'], booked, m);

test('every booked hotel stands on its own dates, in the planner and everywhere else', () => {
  assert.deepEqual(days({ ...m, gapBefore }, ['a', 'b', 'c']), ['a 01-02 01-05', 'b 01-10 01-14', 'c 01-14 01-16']);
  const rows = tripStopDates({ id: 't', hotelIds: ['a', 'b', 'c'] } as never, { ...m, gapBefore }, ['a', 'b', 'c'].map(H), m.startDate);
  assert.deepEqual(rows.map((r) => r.checkIn), Object.values(booked));
});
test('a trip with no gaps is as it was', () => assert.deepEqual(days(m, ['a', 'b', 'c']), ['a 01-02 01-05', 'b 01-05 01-09', 'c 01-09 01-11']));
test('hotels that overlap follow one another', () => assert.deepEqual(gapsFromDates(['a', 'b'], { a: '2027-01-02', b: '2027-01-04' }, m), {}));
test('a night more at the first leaves the booked one where it is', () => {
  const g = gapsForNights({ ...m, gapBefore }, ['a', 'b', 'c'], 'a', 1);
  assert.deepEqual(days({ ...m, nightsByHotel: { ...m.nightsByHotel, a: 4 }, gapBefore: g }, ['a', 'b', 'c'])[1], 'b 01-10 01-14');
});

const S = [{ id: 'a', checkIn: '2027-01-02', checkOut: '2027-01-05' }, { id: 'b', checkIn: '2027-01-10', checkOut: '2027-01-14' }, { id: 'c', checkIn: '2027-01-14', checkOut: '2027-01-16' }];
const placed = (id: string, i: string, o: string) => { const r = placeStay(S, id, i, o)!; return days({ startDate: r.startDate, nightsByHotel: r.nights, gapBefore: r.gaps }, r.order); };
test('the calendar keeps the days between', () => {
  assert.deepEqual(placed('a', '2027-01-03', '2027-01-06'), ['a 01-03 01-06', 'b 01-10 01-14', 'c 01-14 01-16']);
  assert.deepEqual(placed('b', '2027-01-11', '2027-01-15'), ['a 01-02 01-05', 'b 01-11 01-15', 'c 01-15 01-17']);
  assert.deepEqual(placed('c', '2027-01-15', '2027-01-16'), ['a 01-02 01-05', 'b 01-10 01-15', 'c 01-15 01-16']);
});
test('the picked dates are always the ones shown, with days between too', () => {
  const d = (k: number) => new Date(Date.UTC(2027, 0, k)).toISOString().slice(0, 10);
  for (const s of S) for (let i = 1; i < 22; i++) for (let n = 1; n < 6; n++) assert.ok(placed(s.id, d(i), d(i + n)).includes(`${s.id} ${d(i).slice(5)} ${d(i + n).slice(5)}`), `${s.id} ${d(i)} ${n}: ${placed(s.id, d(i), d(i + n))}`);
});
test('a seaplane and a speedboat on one day are both kept', () => {
  const l = (mode: string, departTime: string) => ({ mode, departTime, date: '2027-03-10' }) as never;
  assert.equal(chainLegs([l('seaplane', '14:30'), l('boat', '16:00'), l('boat', '16:00')]).connections?.length, 1);
});
