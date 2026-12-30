import assert from 'node:assert/strict';
import { test } from 'node:test';
import { registerHooks } from 'node:module';
// the app's own files are imported without their ending
registerHooks({ resolve: (s, c, n) => (/^\.{1,2}\//.test(s) && !/\.\w+$/.test(s) ? n(`${s}.ts`, c) : n(s, c)) });
const { flightFromText, flightWays, onlyFlight } = await import('../flightText.ts' as string);

test('a flight number the ways people type it', () => {
  for (const x of ['QF2', 'qf 2', 'QF002', 'qf02', 'QF-2', 'QF\u20132', 'QF\u00a02', ' QF2 ', 'QFA2', 'qfa 2', 'Qantas 2', 'qantas2', 'flight QF2', 'Flight number QF 2', 'QF2A', 'Q F 2', 'Qantas QF2', 'QF ٢']) assert.equal(flightFromText(x), 'QF2', x);
  for (const x of ['British Airways 15', 'BA 0015', 'BA15', 'BAW15', 'flight BA15 to Sydney', 'british airways flight 15', 'BA15 LHR-SYD', 'BA 15 on 3 January', 'BA15/QF3015']) assert.equal(flightFromText(x), 'BA15', x);
  assert.equal(flightFromText('U2 8001'), 'U28001');
  assert.equal(flightFromText('easyJet 8001'), 'U28001');
  assert.equal(flightFromText('6E 1'), '6E1');
  assert.equal(flightFromText('Singapore Airlines 322'), 'SQ322');
  assert.equal(flightFromText('Jet2 123'), 'LS123');
  assert.equal(flightFromText('Aeroméxico 404'), 'AM404');
  assert.equal(flightFromText('S7 Airlines 12'), 'S712');
  assert.equal(flightFromText('T’way Air 101'), 'TW101');
});
test('what is not a flight number', () => {
  for (const x of ['', 'QF', '123', '12 345', 'hello', 'Lomprayah ferry 3', 'BA0', null, undefined]) assert.equal(flightFromText(x), null, String(x));
});
test('the parts of a number', () => {
  const qf2 = [['LHR', 'SIN', 'SYD']];
  assert.equal(flightWays(qf2).length, 2);
  assert.equal(flightWays(qf2, 'SIN', 'SYD').length, 2);
  // a plane heard on another route wins over the list; an unheard one does not
  assert.deepEqual(flightWays([['JFK', 'LAX']], 'JFK', 'SFO', true), [{ from: 'JFK', to: 'SFO' }]);
  assert.deepEqual(flightWays([['JFK', 'LAX']], 'JFK', 'SFO'), [{ from: 'JFK', to: 'LAX' }]);
});

test('the Home box: only a flight number is a flight', () => {
  for (const x of ['BA277', 'ba 277', 'tg607', 'BAW 277', 'U2 8001', '6E 12', ' SQ-317 ']) assert.ok(onlyFlight(x), x);
  for (const x of ['Studio 9', 'Moxy 2', 'a week in Thailand in March', 'Maldives in Jan', '3 Keys', 'top 10', '1 Hotel', 'W Bangkok', 'BA277 hotels', 'Bali', '']) assert.equal(onlyFlight(x), null, x);
});
