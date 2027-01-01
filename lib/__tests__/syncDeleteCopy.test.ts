import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';

// two phones and one pretend server, each phone with lib/sync.ts as it is
const require = createRequire(import.meta.url);
const ts = require('typescript');
const out = ts.transpileModule(readFileSync(new URL('../sync.ts', import.meta.url), 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true } }).outputText;
const lib = (name: string) => {
  const m = { exports: {} as Record<string, unknown> };
  new Function('module', 'exports', 'require', ts.transpileModule(readFileSync(new URL(`../${name}.ts`, import.meta.url), 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true } }).outputText)(m, m.exports, (x: string) => lib(x.slice(2)));
  return m.exports;
};

type Row = { data: Record<string, unknown>; version: number };
type Trip = { id: string; name: string; hotelIds: string[] };
function world() {
  const rows = new Map<string, Row>();
  const keychain: { key: string | null } = { key: null };
  const net = { on: true };
  const fetchFake = async (url: string, init: { body: string }) => {
    if (!net.on) throw new Error('no internet');
    const b = JSON.parse(init.body);
    let answer: unknown = null;
    const row = rows.get(b.p_code);
    if (url.endsWith('space_get')) answer = row ? { ...row } : null;
    else if (!row) { rows.set(b.p_code, { data: b.p_data, version: 1 }); answer = { version: 1 }; }
    else if (b.p_base_version != null && b.p_base_version !== row.version) answer = { conflict: true, ...row };
    else { rows.set(b.p_code, { data: b.p_data, version: row.version + 1 }); answer = { version: row.version + 1 }; }
    return { ok: true, status: 200, text: async () => JSON.stringify(answer) };
  };
  const phone = (trips: Trip[], store = new Map<string, string>()) => {
    const local = { shortlist: [] as string[], trips };
    const AsyncStorage = {
      getItem: async (k: string) => store.get(k) ?? null,
      setItem: async (k: string, v: string) => void store.set(k, v),
      removeItem: async (k: string) => void store.delete(k),
    };
    const stubs: Record<string, unknown> = {
      '@react-native-async-storage/async-storage': { __esModule: true, default: AsyncStorage },
      'react-native': { AppState: { addEventListener: () => ({ remove() {} }) }, Platform: { OS: 'ios' } },
      'expo-modules-core': { requireOptionalNativeModule: () => ({ getSyncKey: async () => keychain.key, setSyncKey: async (v: string) => { keychain.key = v; return true; } }) },
      './brand': { BRAND: { supabaseUrl: 'https://x', supabasePublishableKey: 'k' } },
      './tripDeletes': lib('tripDeletes'),
      './tripMerge': lib('tripMerge'),
      './widgetSync': { resyncWidgetsAndWatch() {} },
      './cloudPassport': { syncPassport: async () => undefined },
    };
    const m = { exports: {} as Record<string, (...a: unknown[]) => Promise<unknown>> };
    new Function('module', 'exports', 'require', 'fetch', 'setTimeout', 'setInterval', out)(m, m.exports, (x: string) => stubs[x] ?? {}, fetchFake, () => 0, () => 0);
    void (m.exports as unknown as { startSync: (h: unknown) => void }).startSync({
      getLocal: () => local,
      applyRemote: (d: { shortlist?: string[]; trips: Trip[] }) => { local.trips = d.trips; if (d.shortlist) local.shortlist = d.shortlist; },
    });
    return { sync: m.exports, local, store };
  };
  const doc = () => [...rows.values()][0]?.data;
  return { rows, net, phone, doc };
}
const trip = (id: string): Trip => ({ id, name: id, hotelIds: ['h'] });

test('deleting empties the server and keeps the phone', async () => {
  const w = world();
  const a = w.phone([trip('tokyo')]);
  await a.sync.syncNow();
  assert.equal((w.doc()!.trips as Trip[]).length, 1);
  assert.equal(await a.sync.deleteServerCopy(), true);
  assert.deepEqual(w.doc(), { v: 1, gone: true });
  assert.equal(a.local.trips.length, 1);
  await a.sync.syncNow();
  assert.deepEqual(w.doc(), { v: 1, gone: true });
});

test('their other phone stops too, and keeps its trips', async () => {
  const w = world();
  const a = w.phone([trip('tokyo')]);
  await a.sync.syncNow();
  const b = w.phone([trip('rome')]);
  await b.sync.syncNow();
  await a.sync.deleteServerCopy();
  b.local.trips = [...b.local.trips, trip('paris')];
  await b.sync.syncNow();
  await b.sync.syncNow();
  assert.deepEqual(w.doc(), { v: 1, gone: true });
  assert.equal(b.local.trips.length, 3);
  assert.equal(await b.sync.syncEnabled(), false);
});

test('installed again after deleting: nothing comes back, nothing goes up', async () => {
  const w = world();
  const a = w.phone([trip('tokyo')]);
  await a.sync.syncNow();
  await a.sync.deleteServerCopy();
  const again = w.phone([trip('new')]);
  await again.sync.syncNow();
  assert.deepEqual(again.local.trips.map((x) => x.id), ['new']);
  assert.deepEqual(w.doc(), { v: 1, gone: true });
});

test('switched on again by hand: everything on the phone goes up', async () => {
  const w = world();
  const a = w.phone([trip('tokyo')]);
  await a.sync.syncNow();
  await a.sync.deleteServerCopy();
  await a.sync.setSyncEnabled(true);
  await a.sync.syncNow();
  await a.sync.syncNow();
  assert.deepEqual((w.doc()!.trips as Trip[]).map((x) => x.id), ['tokyo']);
});

test('no internet: nothing has changed and sync stays on', async () => {
  const w = world();
  const a = w.phone([trip('tokyo')]);
  await a.sync.syncNow();
  w.net.on = false;
  assert.equal(await a.sync.deleteServerCopy(), false);
  w.net.on = true;
  assert.equal(await a.sync.syncEnabled(), true);
  assert.equal((w.doc()!.trips as Trip[]).length, 1);
});
