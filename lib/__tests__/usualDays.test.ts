import assert from 'node:assert/strict';
import { test } from 'node:test';
// @ts-ignore node --test reads the .ts file directly
import { askAgain, usualDays } from '../usualDays.ts';

const wd = (d: string) => new Date(`${d}T12:00:00Z`).getUTCDay();
test('usual times come from the same weekday, close to today', () => {
  assert.deepEqual(usualDays('2027-08-10', '2026-12-29'), ['2027-01-05', '2026-12-22']);
  assert.deepEqual(usualDays('2027-08-08', '2026-12-29'), ['2027-01-03', '2026-12-27']);
  for (let i = 10; i < 400; i++) {
    const d = new Date(Date.parse('2026-12-29T12:00:00Z') + i * 86400000).toISOString().slice(0, 10);
    const [a, b] = usualDays(d, '2026-12-29');
    assert.equal(wd(a), wd(d));
    assert.equal(wd(b), wd(d));
    assert.ok(a < d && a >= '2026-12-31' && b < '2026-12-28');
  }
});
test('a day this close has its own timetable or none', () => {
  assert.deepEqual(usualDays('2027-01-05', '2026-12-29'), []);
  assert.deepEqual(usualDays('2026-12-20', '2026-12-29'), []);
});
test('asked again from three weeks before, never every time the app opens', () => {
  const now = Date.parse('2027-07-25T12:00:00Z');
  assert.equal(askAgain('2027-08-10', '2027-06-01', 0, now), false);
  assert.equal(askAgain('2027-08-10', '2027-07-25', 0, now), true);
  assert.equal(askAgain('2027-08-10', '2027-07-25', now - 86400000, now), false);
  assert.equal(askAgain('2027-08-10', '2027-08-09', now - 13 * 3600000, now), true);
  assert.equal(askAgain('2027-08-10', '2027-08-12', 0, now), false);
});
