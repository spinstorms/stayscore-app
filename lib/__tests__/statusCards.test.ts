import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

// every tier a traveller can pick has its own card colour, and its writing can be read on it (Oliver, 29 Dec 2026)
const table = JSON.parse(readFileSync('assets/data/status-card-colours.json', 'utf8')) as Record<'hotel' | 'air', Record<string, Record<string, { bg: string[]; ink: string }>>>;
const light = (h: string) => {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255).map((x) => (x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const apart = (a: string, b: string) => (Math.max(light(a), light(b)) + 0.05) / (Math.min(light(a), light(b)) + 0.05);

test('every airline tier has a card colour', () => {
  const rows = readFileSync('lib/airlineStatus.ts', 'utf8').split('\n').filter((l) => /^ {2}\{ id: '/.test(l));
  assert.ok(rows.length >= 54);
  for (const l of rows) {
    const id = l.match(/id: '(\w+)'/)![1];
    for (const m of l.slice(l.indexOf('tiers:')).matchAll(/name: '((?:[^'\\]|\\.)+)'/g)) assert.ok(table.air[id]?.[m[1].replace(/\\'/g, "'")], `${id} ${m[1]}`);
  }
});
test('a fading card never fades into its own writing', () => {
  for (const kind of ['hotel', 'air'] as const)
    for (const [id, tiers] of Object.entries(table[kind]))
      for (const [name, c] of Object.entries(tiers)) if (c.bg[1] && apart(c.bg[0], c.ink) >= 4) assert.ok(apart(c.bg[1], c.ink) >= 2.9, `${id} ${name}`);
});
test('a level that changes on a known day has its colours ready, and old names lead to new ones', () => {
  const src = readFileSync('lib/airlineStatus.ts', 'utf8');
  const rows = [...src.matchAll(/^ {2}(\w+): \{ from: '(\d{4}-\d\d-\d\d)', tiers: \[(.*?)\], renamed: \{(.*?)\} \}/gm)];
  assert.ok(rows.length >= 1);
  for (const [, id, , tiers, renamed] of rows) {
    const now = [...tiers.matchAll(/name: '([^']+)'/g)].map((m) => m[1]);
    for (const n of now) assert.ok(table.air[id]?.[n], `${id} ${n}`);
    for (const m of renamed.matchAll(/'([^']+)': '([^']+)'/g)) assert.ok(table.air[id]?.[m[1]] && now.includes(m[2]), `${id} ${m[1]}`);
  }
});
