import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

const file = JSON.parse(readFileSync(new URL('../../assets/data/hotel-kinds.json', import.meta.url), 'utf8')) as Record<string, string>;
const kinds = new Map(Object.entries(file).flatMap(([k, ids]) => ids.split(' ').map((id) => [id, k] as const)));

test('beach resorts are beach resorts', () => {
  for (const id of ['kudadoo-maldives', 'st-regis-maldives']) assert.match(kinds.get(id) ?? '', /b/, id);
  // on a beach, but a cold-water lodge in South Africa is not what people mean (Oliver, 27 Dec 2026)
  assert.doesNotMatch(kinds.get('gwegwe-beach-lodge') ?? '', /b/);
});
