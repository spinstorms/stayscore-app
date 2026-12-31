import assert from 'node:assert/strict';
import { test } from 'node:test';
import { registerHooks } from 'node:module';
// tripExport.ts pulls in React Native for sharing: the phone's parts are stood in for by empty ones
const none = 'data:text/javascript,' + encodeURIComponent("const f = () => undefined; export { f as File, f as Paths, f as Platform, f as Share, f as setStringAsync, f as shareAsync, f as lightImpact, f as getBestMonths, f as isBestInMonth, f as computeStayOdds };");
registerHooks({ resolve: (s, c, n) => (/^(?:expo|react-native)/.test(s) || /\/(?:haptics|insights|scoring)$/.test(s) ? n(none, c) : /^\.{1,2}\//.test(s) && !/\.\w+$/.test(s) ? n(`${s}.ts`, c) : n(s, c)) });
const { addToOpenTrip, joinLeg } = await import('../legSlots.ts' as string);
const { legFlights } = await import('../tripExport.ts' as string);
const { parseBooking } = await import('../bookingImport.ts' as string);
const fly = (carrier: string, fromCode: string, toCode: string, date?: string, departTime = '10:00') => ({ mode: 'flight', carrier, fromCode, toCode, date, departTime });
const put = (...legs: any[]) => legs.reduce((m, l) => addToOpenTrip(m, l), {} as any);
const show = (l: any) => legFlights(l).map((x: any) => x.carrier).join(' ');

test('there and back with no hotel: both flights are kept (31 Dec 2026: the way home took the place of the way there)', () => {
  const out = fly('TG 917', 'LHR', 'BKK', '2027-06-14'), home = fly('TG 916', 'BKK', 'LHR', '2027-06-28');
  for (const m of [put(out, home), put(home, out)]) { assert.equal(show(m.arrivalLeg), 'TG 917'); assert.equal(show(m.departureLeg), 'TG 916'); }
});
test('home the next day, or the same day, is still the way home', () => {
  const m = put(fly('BA 1430', 'LHR', 'EDI', '2027-03-01', '07:00'), fly('BA 1465', 'EDI', 'LHR', '2027-03-01', '20:00'));
  assert.equal(show(m.arrivalLeg), 'BA 1430'); assert.equal(show(m.departureLeg), 'BA 1465');
});
test('connections stay one journey, each way', () => {
  const m = put(fly('LO 492', 'TOS', 'WAW', '2027-02-20'), fly('LO 281', 'WAW', 'LHR', '2027-02-20', '18:00'), fly('LO 282', 'LHR', 'WAW', '2027-03-02'), fly('LO 491', 'WAW', 'TOS', '2027-03-02', '19:00'));
  assert.equal(show(m.arrivalLeg), 'LO 492 LO 281'); assert.equal(show(m.departureLeg), 'LO 282 LO 491');
});
test('three flights weeks apart: none is lost', () => {
  const m = put(fly('A1', 'LHR', 'BKK', '2027-06-01'), fly('C1', 'DPS', 'LHR', '2027-06-28'), fly('B1', 'BKK', 'DPS', '2027-06-14'));
  assert.equal([show(m.arrivalLeg), show(m.departureLeg)].join(' ').split(' ').sort().join(), 'A1,B1,C1');
});
test('the same flight again takes its own place, with its new time', () => {
  const m = put(fly('JQ 87', 'SIN', 'DPS', '2027-01-01', '19:25'), fly('JQ87', 'SIN', 'DPS', '2027-01-01', '20:05'));
  assert.equal(legFlights(m.arrivalLeg).length, 1); assert.equal(m.arrivalLeg.departTime, '20:05'); assert.equal(m.departureLeg, undefined);
});
test('a transfer never takes the flight away', () => {
  const j = joinLeg(fly('JQ 87', 'SIN', 'DPS', '2027-01-01'), { mode: 'transfer', carrier: 'Grab', date: '2027-01-01', departTime: '23:00' });
  assert.equal(show(j), 'JQ 87 Grab');
});
test('the terminal under the landing place is not where it leaves from', () => {
  const [l] = parseBooking('TG 916\n28 Jun 2027 13:20 Bangkok Suvarnabhumi (BKK)\n28 Jun 2027 19:45 London Heathrow (LHR) Terminal 2', [], 'x', new Date('2026-12-31'));
  assert.equal(l.terminal, undefined);
});
