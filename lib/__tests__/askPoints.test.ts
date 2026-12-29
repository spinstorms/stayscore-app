import assert from 'node:assert/strict';
import { test } from 'node:test';
// @ts-ignore node's test runner needs the .ts extension
import { readAnswer } from '../askPoints.ts';

test('headline and sentence, each with its subject', () => {
  const a = readAnswer('• Loved by guests: Guests score 99% from 3303 reviews.\n• **Hot springs**: Private pools fed by the volcano.\n• Late flight: Check-in is at 15:00.\nBottom line: A lovely pick for couples.');
  assert.equal(a.line, 'A lovely pick for couples.');
  assert.deepEqual(a.points.map((p) => [p.head, p.subject]), [['Loved by guests', 'guests'], ['Hot springs', 'water'], ['Late flight', 'travel']]);
  assert.equal(a.points[0].body, 'Guests score 99% from 3,303 reviews.');
  assert.equal(a.points[2].body, 'Check-in is at 15:00.');
});
test('old style bullets without a headline still draw', () => {
  const a = readAnswer('• Nayara Springs offers exceptional service.\n• Ranked 1st of 25 in Costa Rica.\nBottom line: Yes.');
  assert.equal(a.points.length, 2);
  assert.equal(a.points[0].head, undefined);
  assert.equal(a.points[0].icon, 'star');
});
test('the plain answer from our own data: the first line leads', () => {
  const a = readAnswer('Soneva Fushi scores 96% on StayOdds.\nGuests rate it 97% and critics 94%.\nPool: heated all year.');
  assert.equal(a.line, 'Soneva Fushi scores 96% on StayOdds.');
  assert.deepEqual(a.points.map((p) => p.subject), ['guests', 'water']);
});
test('another language keeps its own word for the last line', () => {
  const a = readAnswer('• Service: Très attentionné.\nEn bref : Parfait à deux.');
  assert.equal(a.line, 'Parfait à deux.');
  assert.equal(a.points.length, 1);
});
test('a time or a year is never cut as a headline', () => {
  assert.equal(readAnswer('• Check-in is from 15:00 every day').points[0].head, undefined);
  assert.equal(readAnswer('• Opened in 2012 with new villas').points[0].body, 'Opened in 2012 with new villas');
});
