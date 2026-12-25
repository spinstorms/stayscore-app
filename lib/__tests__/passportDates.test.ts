import assert from 'node:assert/strict';
import { test } from 'node:test';
// @ts-ignore
import { addMonths, passportState, readTyped, reminderDates, typedDate } from '../passportDates.ts';
const now = Date.UTC(2026, 11, 25);
test('months', () => {
  assert.equal(addMonths('2027-08-31', -6), '2027-02-28');
  assert.equal(addMonths('2027-01-15', -3), '2026-10-15');
  assert.equal(addMonths('2027-11-30', 3), '2028-02-29');
});
test('typing', () => {
  assert.equal(typedDate('0904203'), '09/04/203');
  assert.equal(typedDate('09/'), '09');
  assert.equal(readTyped('09/04/2031', now), '2031-04-09');
  assert.equal(readTyped('31/02/2031', now), null);
  assert.equal(readTyped('09/04/2091', now), null);
});
test('reminders still to come', () => {
  assert.deepEqual(reminderDates('2031-04-09', now).map((x: { months: number }) => x.months), [9, 6, 3]);
  assert.deepEqual(reminderDates('2027-05-09', now).map((x: { months: number }) => x.months), [3]);
});
test('state', () => {
  const trip = [{ country: 'TH', day: '2027-01-16' }];
  assert.equal(passportState('2026-12-01', '2026-12-25', trip).kind, 'over');
  assert.deepEqual(passportState('2027-05-01', '2026-12-25', trip), { kind: 'trip', country: 'TH', day: '2027-01-16', ends: false });
  assert.deepEqual(passportState('2027-01-10', '2026-12-25', trip), { kind: 'trip', country: 'TH', day: '2027-01-16', ends: true });
  assert.equal(passportState('2027-07-16', '2026-12-25', trip).kind, 'soon');
  assert.equal(passportState('2031-04-09', '2026-12-25', trip).kind, 'fine');
});
