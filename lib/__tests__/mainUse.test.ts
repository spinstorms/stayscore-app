import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';

const ts = createRequire(import.meta.url)('typescript');
/** lib/mainUse.ts on a phone with this saved */
const phone = (saved: string | null) => {
  const m = { exports: {} as typeof import('../mainUse') };
  const kept: string[] = [];
  const stubs: Record<string, unknown> = { '@react-native-async-storage/async-storage': { __esModule: true, default: { getItem: async () => saved, setItem: async (_k: string, v: string) => void kept.push(v) } }, react: {} };
  new Function('module', 'exports', 'require', ts.transpileModule(readFileSync(new URL('../mainUse.ts', import.meta.url), 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true } }).outputText)(m, m.exports, (x: string) => stubs[x]);
  return { ...m.exports, kept };
};
const { opensOnFlights } = phone(null);
const home = { url: null, action: false, path: '/' };

test('only somebody who came for flights starts on Flights', () => {
  assert.equal(opensOnFlights('flights', home), true);
  for (const use of ['hotels', 'both', null] as const) assert.equal(opensOnFlights(use, home), false);
});
test('never over a link, the icon menu or another page', () => {
  assert.equal(opensOnFlights('flights', { ...home, url: 'stayodds://hotel/x' }), false);
  assert.equal(opensOnFlights('flights', { ...home, action: true }), false);
  assert.equal(opensOnFlights('flights', { ...home, path: '/my-trips' }), false);
});
test('the answer is remembered, and a damaged one means not asked', async () => {
  assert.equal(await phone('flights').readMainUse(), 'flights');
  assert.equal(await phone('x').readMainUse(), null);
  const p = phone(null);
  p.setMainUse('hotels');
  assert.equal(await p.readMainUse(), 'hotels');
  assert.deepEqual(p.kept, ['hotels']);
});
