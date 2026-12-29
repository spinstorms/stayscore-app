import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import test from 'node:test';

// a Google map drawn directly can start Google Maps and then leave: every map in the app stays black (29 Dec 2026)
test('every Google map goes through components/map/GoogleMap.native.tsx', () => {
  const files = [...readdirSync('components').map((f) => `components/${f}`), ...readdirSync('components/map').map((f) => `components/map/${f}`)].filter((f) => f.endsWith('.tsx'));
  const direct = files.filter((f) => !f.endsWith('map/GoogleMap.native.tsx') && /<GoogleMaps\.View|<GoogleMaps\.GoogleMapsView/.test(readFileSync(f, 'utf8')));
  assert.deepEqual(direct, []);
  assert.match(readFileSync('app/_layout.tsx', 'utf8'), /<GoogleMapsStarter \/>/);
});
