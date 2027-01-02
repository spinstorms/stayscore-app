import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';

// Oliver, 2 Jan 2027: UA 2202 was in the air from Chicago, and the app saved the day's first flight of that number (Bozeman to
// Chicago, landed five hours before). A plane heard flying now has to choose the timetable's flight from the airport it left.
const status = readFileSync(new URL('../flightStatus.ts', import.meta.url), 'utf8');
const screen = readFileSync(new URL('../../components/FlightsScreen.tsx', import.meta.url), 'utf8');

test('a heard plane picks the flight from the airport it left, also when the free route names another landing airport', () => {
  const body = /export function partOfSchedule\([^)]*\)[^{]*\{([\s\S]*?)\n\}/.exec(status)![1];
  // the function itself, run on UA 2202's real timetable answer
  const partOfSchedule = new Function('all', 'part', body.replace(/ as [A-Za-z]+/g, '')) as (all: unknown, part: unknown) => { fromCode: string; toCode: string; departTime: string } | null;
  const all = { fromCode: 'BZN', toCode: 'ORD', departTime: '12:40', arriveTime: '16:51', day: 'matched', legs: [{ fromCode: 'BZN', toCode: 'ORD', departTime: '12:40', arriveTime: '16:51' }, { fromCode: 'ORD', toCode: 'IAD', departTime: '18:10', arriveTime: '21:14' }] };
  const heard = partOfSchedule(all, { from: 'ORD', to: 'EWR', soft: true })!;
  assert.deepEqual([heard.fromCode, heard.toCode, heard.departTime], ['ORD', 'IAD', '18:10']);
  // a part chosen by hand is still strict: no times of another part
  assert.equal(partOfSchedule(all, { from: 'ORD', to: 'EWR' }), null);
  assert.equal(partOfSchedule(all, { from: 'BZN', to: 'ORD' })!.departTime, '12:40');
  // heard on a route the timetable doesn't have at all: the timetable as it is
  assert.equal(partOfSchedule(all, { from: 'DEN', to: 'SFO', soft: true })!.fromCode, 'BZN');
  assert.equal(partOfSchedule(all, null), all);
});

test('both ways of adding a flight pass the heard plane on', () => {
  assert.equal(screen.split("number.info?.now ? { from: number.info.from, to: number.info.to, soft: true } : null").length - 1, 2);
});
