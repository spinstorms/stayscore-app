import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readFileSync } from 'node:fs';

// Oliver, 2 Jan 2027: "Every flight arrival time should say that local time when you arrive. That's very, very important to me."
// It was lost twice in redesigns, so every screen that prints a landing time is named here and must carry the time at home.
const read = (f: string) => readFileSync(new URL(`../../${f}`, import.meta.url), 'utf8');

test('the clock at home is worked out once, and left out only when home shares the clock', () => {
  const src = read('lib/homeTime.ts');
  const body = /export function homeLanding\([^]*?\{\n([^]*?)\n\}/.exec(src)![1];
  const homeLanding = new Function('lt', body) as (lt: unknown) => string | null;
  assert.equal(homeLanding({ arriveHome: '09:00 +1d', arriveLocal: '16:00 +1d', diffLabel: '+7h' }), '09:00');
  assert.equal(homeLanding({ arriveHome: '16:00', arriveLocal: '16:00' }), null);
  assert.equal(homeLanding({ arriveHome: '16:00', arriveLocal: '16:00 +1d', diffLabel: 'same time' }), null);
  assert.equal(homeLanding(null), null);
});

test('every screen with a landing time shows the time at home', () => {
  for (const f of ['components/trips/FlightBox.tsx', 'components/trips/TripFlightCard.tsx', 'components/trips/NextUpBlock.tsx', 'components/SimpleHome.tsx', 'components/flights/ComingUp.tsx', 'components/TentFlightView.native.tsx', 'lib/tripCalendar.ts'])
    assert.match(read(f).replace(/import .*homeTime.*/, ''), /homeLanding\(/, `${f} prints a landing time without the time at home`);
  const flights = read('components/FlightsScreen.tsx');
  // the top of Flights and a flight's own page: each landing on the flap board
  const landings = flights.split('\n').filter((l) => /\{ k: 'in', label:/.test(l));
  assert.equal(landings.length, 2);
  for (const l of landings) assert.match(l, /home: homeLanding\(/);
  assert.match(read('components/WideHome.tsx'), /k: 'in'.*home: homeTime/);
  for (const f of ['components/FlightPassCard.tsx', 'components/FlipClock.tsx']) assert.match(read(f), /lt\.arriveHome/);
});
