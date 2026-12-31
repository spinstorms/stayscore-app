import assert from 'node:assert/strict';
import { test } from 'node:test';
// @ts-ignore the test runner reads the .ts file itself
import { hotelMoment, stayCardTimes } from '../stayCards.ts';

const off = (zone: string, d: Date) => {
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-GB', { timeZone: zone, year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric', hourCycle: 'h23' }).formatToParts(d).map((x) => [x.type, +x.value]));
  return (Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute) - Math.floor(d.getTime() / 60000) * 60000) / 60000;
};
const at = (ms: number) => new Date(ms).toISOString().slice(0, 16);
const stay = { checkIn: '2027-01-15', checkOut: '2027-01-18', nights: 3 };

test('the hour is the hotel\'s own, not the phone\'s', () => {
  assert.equal(at(hotelMoment('2027-01-15', 15, 'Asia/Bangkok', off)), '2027-01-15T08:00');
  assert.equal(at(hotelMoment('2027-07-15', 15, 'Europe/London', off)), '2027-07-15T14:00');
});

test('one card a day: check-in, each night, the last morning', () => {
  const c = stayCardTimes(stay, 'Asia/Bangkok', [], off);
  assert.deepEqual(c.map((x: { kind: string; night: number; startAt: number }) => [x.kind, x.night, at(x.startAt)]), [
    ['checkin', 1, '2027-01-15T01:00'], ['stay', 2, '2027-01-16T03:00'], ['stay', 3, '2027-01-17T03:00'], ['stay', 3, '2027-01-18T01:00'],
  ]);
});

test('it waits for the flight: landing 10:00 gives noon, landing in the evening gives the night card', () => {
  const noon = stayCardTimes(stay, 'Asia/Bangkok', [Date.parse('2027-01-15T03:00Z')], off);
  assert.deepEqual([noon[0].kind, at(noon[0].startAt)], ['checkin', '2027-01-15T05:00']);
  const late = stayCardTimes(stay, 'Asia/Bangkok', [Date.parse('2027-01-15T12:00Z')], off);
  assert.deepEqual([late[0].kind, late[0].night, at(late[0].startAt)], ['stay', 1, '2027-01-15T14:00']);
});

test('dates that make no sense give no card', () => {
  assert.deepEqual(stayCardTimes({ checkIn: '2027-01-18', checkOut: '2027-01-15', nights: 0 }, null, [], off), []);
});

test('a flight home early on the last morning is not you arriving', () => {
  const c = stayCardTimes(stay, 'Asia/Bangkok', [Date.parse('2027-01-18T01:00Z')], off);
  assert.deepEqual([c[0].kind, at(c[0].startAt)], ['checkin', '2027-01-15T01:00']);
});
