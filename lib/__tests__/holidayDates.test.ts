import assert from 'node:assert/strict';
import { mock, test } from 'node:test';
// @ts-ignore node's test runner needs the .ts extension
import { findQuickDate, holidayDates, quickDates } from '../dates.ts';

const at = (iso: string) => {
  mock.timers.reset();
  mock.timers.enable({ apis: ['Date'], now: new Date(`${iso}T10:00:00`) });
};

test('a holiday that has gone is not offered again until it is near', () => {
  at('2026-12-28');
  const keys = holidayDates().filter((x) => x.key !== 'weekend').sort((a, b) => a.checkin.localeCompare(b.checkin)).map((x) => x.key);
  assert.deepEqual(keys, ['newyear', 'lunar', 'valentines', 'easter', 'summer']);
  assert.equal(quickDates().find((x) => x.key === 'lunar')?.checkin, '2027-02-05');
  at('2027-04-01');
  assert.ok(quickDates().some((x) => x.key === 'christmas'));
  mock.timers.reset();
});

test('Lunar New Year moves on, and a link to a hidden holiday still opens', () => {
  at('2027-06-01');
  assert.equal(findQuickDate('lunar')?.checkin, '2028-01-25');
  at('2026-12-28');
  assert.equal(findQuickDate('christmas')?.checkin, '2027-12-23');
  // past the last year in the table: left out, never guessed
  at('2031-06-01');
  assert.equal(findQuickDate('lunar'), undefined);
  mock.timers.reset();
});
