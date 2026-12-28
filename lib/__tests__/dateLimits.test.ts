import assert from 'node:assert/strict';
import test from 'node:test';
// @ts-ignore
import { onWeekday, runOn, yearsBack } from '../dateLimits.ts';
// @ts-ignore
import { addDays, weekday } from '../priceDates.ts';
// @ts-ignore
import { localHolidays, oktoberfest } from '../localHolidays.ts';

test('the next weekday, and a broken date comes straight back', () => {
  assert.equal(onWeekday('2026-11-22', 3, weekday, addDays), '2026-11-26');
  assert.equal(onWeekday('2026-11-26', 3, weekday, addDays), '2026-11-26');
  assert.equal(onWeekday('NaN-11-22', 3, weekday, addDays), 'NaN-11-22');
});

test('a holiday list for a broken year ends', () => {
  assert.deepEqual(oktoberfest(2026), ['2026-09-19', '2026-10-04']);
  assert.ok(localHolidays({ location: 'Munich', country: 'Germany' }, [2027]).some((h: { name: string }) => h.name === 'Oktoberfest'));
  assert.deepEqual(oktoberfest(NaN).length, 2);
});

test('years back stops', () => {
  assert.equal(yearsBack((n: number) => n >= 3), 3);
  assert.equal(yearsBack(() => false), 10);
});

test('longitudes run on over the date line, and bad ones end', () => {
  assert.equal(runOn(-170, 170), 190);
  assert.equal(runOn(170, -170), -190);
  assert.equal(runOn(10, undefined), 10);
  assert.equal(runOn(Infinity, 0), Infinity);
  assert.ok(Number.isNaN(runOn(NaN, 0)));
});
