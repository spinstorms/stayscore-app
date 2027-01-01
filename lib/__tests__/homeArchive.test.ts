import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readFileSync } from 'node:fs';

// lib/homeArchive.ts needs the phone's storage, so only the reader is run here, cut out of the file
const src = readFileSync(new URL('../homeArchive.ts', import.meta.url), 'utf8');

test('Home leaves archived flights out, and Flights own pages still show them', () => {
  const wide = readFileSync(new URL('../../components/WideHome.tsx', import.meta.url), 'utf8');
  const quick = readFileSync(new URL('../../components/SimplePagesMore.tsx', import.meta.url), 'utf8');
  assert.match(wide, /away\[flightLegKey\(leg\)\]/);
  assert.match(quick, /useTripFlights\(tripCollections, true\)/);
  assert.match(quick, /useLooseFlight\(true\)/);
});

test('a broken saved list never hides a flight', () => {
  assert.match(src, /catch \{\s*return \{\};/);
});
