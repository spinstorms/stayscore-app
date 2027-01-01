import test from 'node:test';
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
// @ts-ignore the test loader is plain JavaScript
import { load } from './helpers/appModules.mjs';

// S9 and S10 (1 Jan 2027): a landing read off the seat screen, pasted, or moved with plus and minus must move the live card with no internet
const g = globalThis as any;
g.kept = new Map<string, string>();
registerHooks({
  resolve: (spec: string, ctx: any, next: any) => (/async-storage/.test(spec) ? { url: 'file:///kept.cjs', shortCircuit: true, format: 'commonjs' } : next(spec, ctx)),
  load: (url: string, ctx: any, next: any) =>
    url === 'file:///kept.cjs'
      ? { format: 'commonjs', shortCircuit: true, source: `const k = globalThis.kept; module.exports = { getItem: async (a) => k.get(a) ?? null, setItem: async (a, b) => void k.set(a, String(b)), removeItem: async (a) => void k.delete(a), multiGet: async (l) => l.map((a) => [a, k.get(a) ?? null]), getAllKeys: async () => [...k.keys()] };` }
      : next(url, ctx),
} as any);

const HOUR = 3600000;
const now = Date.now();
const dep = Math.floor((now - HOUR) / 60000) * 60000, arr = dep + 3 * HOUR;
const day = new Date(dep).toISOString().slice(0, 10);
const card = { mode: 'flight', flightNumber: 'BA447', flightCode: 'BA 447', flightDate: day, fromCode: 'DUB', toCode: 'LHR', departAtMs: dep, arriveAtMs: arr, targetTimestampMs: arr };
const sent: any[] = [];
let calls = 0;
g.fetch = async () => { calls += 1; throw new Error('no internet'); };
g.testBridge = new Proxy({}, { get: (_t, k) => (k === 'updateLiveActivity' ? async (p: any) => { sent.push(p); return true; } : k === 'then' ? undefined : () => null) });
g.kept.set('stayodds_live_payload_v1', JSON.stringify(card));
const { setManualLanding } = load('flightStatus') as typeof import('../flightStatus');
const settle = async () => { for (let i = 0; i < 40; i += 1) await new Promise((r) => setTimeout(r, 25)); };
const last = (k: string) => sent.filter((p) => k in p).at(-1)?.[k];

test('S9: a landing read off the screen moves the card to the minute, with no internet', async () => {
  await setManualLanding('BA447', day, arr + 3 * 60000, arr);
  await settle();
  assert.equal(last('arriveAtMs'), arr + 3 * 60000);
  assert.equal(last('targetTimestampMs'), arr + 3 * 60000);
  assert.ok(last('arriveNew'));
  assert.equal(last('liveKnown'), undefined, 'your own word is not news from the flight data');
});
test('S10: plus and minus move it again, earlier too, never twice over', async () => {
  await setManualLanding('BA447', day, arr + 18 * 60000, arr);
  await settle();
  assert.equal(last('arriveAtMs'), arr + 18 * 60000);
  await setManualLanding('BA447', day, arr - 7 * 60000, arr);
  await settle();
  assert.equal(last('arriveAtMs'), arr - 7 * 60000);
});
test('taking it off puts the saved landing back', async () => {
  await setManualLanding('BA447', day, null);
  await settle();
  assert.equal(JSON.parse(g.kept.get('stayodds_live_payload_v1')).arriveAtMs, arr);
});
