import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
// @ts-ignore node runs the .ts file itself
import { addFlightOpened, addFlightWaiting, askAddFlight, onAddFlightAsked } from '../addFlightAsk.ts';

// Oliver, 2 Jan 2027: "If I click new flight, it should just open up a new flight, not the flights page."
test('a press of New flight waits until the window is open, and not for ever', () => {
  let told = 0;
  const off = onAddFlightAsked(() => { told++; });
  assert.equal(addFlightWaiting(), false);
  askAddFlight();
  assert.equal(told, 1);
  // the page is built again on the way: the press is still there for the new one
  assert.equal(addFlightWaiting(), true);
  assert.equal(addFlightWaiting(), true);
  addFlightOpened();
  assert.equal(addFlightWaiting(), false);
  askAddFlight();
  assert.equal(addFlightWaiting(Date.now() + 9000), false);
  off();
  askAddFlight();
  assert.equal(told, 2);
  addFlightOpened();
});
test('the Trips button asks, and the Flights page listens and uses the press up only when it opens the window', () => {
  const read = (f: string) => readFileSync(new URL(`../../components/${f}`, import.meta.url), 'utf8');
  assert.match(read('TripsBuilderScreen.tsx'), /label: t\('New flight'\), go: \(\) => \(askAddFlight\(\),/);
  assert.match(read('FlightsScreen.tsx'), /addFlightOpened\(\); setAddingMine\(true\);/);
});
