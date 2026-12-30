import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { test } from 'node:test';

// Android loads the tabs before you open them. A page shared by several tabs (the map) then came first in each of them, and
// Trips, Explore and Compare all opened the map (30 Dec 2026). Each of those tabs has to name its own first page.
test('every tab with a shared page says which page it starts on', () => {
  const root = 'app/(tabs)';
  const shared = readdirSync(root).filter((d) => d.includes(','));
  assert.ok(shared.length > 0);
  for (const dir of shared) {
    for (const g of dir.slice(1, -1).split(',')) {
      const layout = readFileSync(`${root}/(${g})/_layout.tsx`, 'utf8');
      const anchor = layout.match(/unstable_settings = \{ anchor: '([^']+)' \}/)?.[1];
      assert.ok(anchor, `(${g}) names no first page`);
      assert.ok(existsSync(`${root}/(${g})/${anchor}.tsx`), `(${g}): no page ${anchor}`);
      assert.match(layout, new RegExp(`screen="${anchor}"`));
    }
  }
});
