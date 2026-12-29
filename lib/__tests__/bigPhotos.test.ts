import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

// 29 Dec 2026: these big photos were of another hotel (Morro Bay for Elk, Tokyo for Kirishima), or a badge or advert was on them
const read = (f: string) => JSON.parse(readFileSync(`assets/data/${f}.json`, 'utf8')) as { photos: Record<string, string> };

test('the big photos found to be of another hotel never come back', () => {
  const all = ['hero-photos', 'collection-photos', 'gallery-sharp', 'wide-photos'].flatMap((f) => Object.entries(read(f).photos));
  const wrong: Record<string, string> = { 'harbor-house-inn': '379006003', gajoen: '76720718' };
  for (const [id, photo] of all) if (wrong[id]) assert.ok(!photo.includes(wrong[id]), `${id} shows another hotel`);
});
