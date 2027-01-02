import { strict as assert } from 'node:assert';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

// Oliver, 2 Jan 2027: choosing Flights changed almost nothing on Home
const quick = readFileSync('components/SimpleHome.tsx', 'utf8');
const full = readFileSync('components/HomeFull.tsx', 'utf8');

test('Quick view has its own arrangement for somebody who came for flights, hotels last', () => {
  const part = quick.slice(quick.indexOf('if (flightsFirst) {'), quick.indexOf('} else if (lap) {'));
  for (const x of ['tiles.add()', 'tiles.boards', 'tiles.passport', 'tripsCard']) assert.ok(part.includes(x), x);
  assert.ok(part.lastIndexOf('hotelsCard') > part.lastIndexOf('tripsCard'));
});

test('the full Home puts the flight tiles above the hotel of the day for them', () => {
  assert.ok(full.includes('<FlightTiles gap={GAP}') && full.includes('<FlyingCard') && full.includes('<ComingFlights') && full.includes('<FlightTiles two gap'));
  assert.ok(full.includes('flightsFirst || (lap && !flying) || moved ? null'));
});
