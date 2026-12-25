/**
 * The rules for keeping one list in step between your own Apple devices through your own iCloud (Oliver 25 Dec: "saved
 * locally and then synced", never on our server). iCloud keeps only the last copy written, so every item carries the time
 * it last changed and deletions are remembered: whichever copy survives, each device puts back what it is missing.
 * Pure, tested in lib/__tests__/cloudMerge.test.ts.
 */
// @ts-ignore node's test runner needs the .ts extension
import { print } from './passportSync.ts';

export interface CloudItem { id: string }
/** what this device last knew: id → fingerprint and when it changed; and what was deleted, when */
export interface Ledger { t: Record<string, { p: string; at: number }>; gone: Record<string, number> }
export interface CloudDoc { v: 1; items: { at: number; d: CloudItem }[]; gone: Record<string, number> }

const YEAR = 366 * 86400000;

/** notes what changed on this device since last time. With no ledger yet nothing is "new": other devices' edits win. */
export function stamp(list: CloudItem[], old: Ledger | null, now: number): Ledger {
  const t: Ledger['t'] = {};
  const gone = { ...(old?.gone ?? {}) };
  for (const x of list) {
    const p = print(x);
    const was = old?.t[x.id];
    t[x.id] = was?.p === p ? was : { p, at: old ? Math.max(now, (was?.at ?? 0) + 1, (gone[x.id] ?? 0) + 1) : 1 };
    if (old) delete gone[x.id];
  }
  if (old) for (const [id, w] of Object.entries(old.t)) if (!t[id]) gone[id] = Math.max(now, w.at + 1);
  return { t, gone };
}

export function readCloudDoc(raw: string | null | undefined): CloudDoc | null {
  try {
    const d = raw ? JSON.parse(raw) : null;
    if (!d || d.v !== 1 || !Array.isArray(d.items)) return null;
    const items = d.items.filter((x: any) => x && typeof x.at === 'number' && x.d && typeof x.d.id === 'string');
    const gone = Object.fromEntries(Object.entries(d.gone && typeof d.gone === 'object' ? d.gone : {}).filter(([, v]) => typeof v === 'number')) as Record<string, number>;
    return { v: 1, items, gone };
  } catch {
    return null;
  }
}

/** both sides put together; the same answer on every device, whichever one works it out */
export function mergeCloud(list: CloudItem[], ledger: Ledger, doc: CloudDoc | null, now: number): { list: CloudItem[]; ledger: Ledger; changedHere: boolean; changedThere: boolean } {
  const best = new Map<string, { at: number; p: string; d: CloudItem }>();
  const take = (d: CloudItem, at: number, p: string) => {
    const b = best.get(d.id);
    if (!b || at > b.at || (at === b.at && p > b.p)) best.set(d.id, { at, p, d });
  };
  for (const x of list) take(x, ledger.t[x.id].at, ledger.t[x.id].p);
  for (const x of doc?.items ?? []) take(x.d, x.at, print(x.d));
  const gone: Record<string, number> = { ...ledger.gone };
  for (const [id, at] of Object.entries(doc?.gone ?? {})) gone[id] = Math.max(gone[id] ?? 0, at);
  const t: Ledger['t'] = {};
  const out: CloudItem[] = [];
  for (const [id, b] of best) {
    if ((gone[id] ?? 0) > b.at) continue;
    delete gone[id];
    t[id] = { p: b.p, at: b.at };
    out.push(b.d);
  }
  for (const id of Object.keys(gone)) if (now - gone[id] > YEAR) delete gone[id];
  const face = (x: Record<string, { p: string; at: number }>, g: Record<string, number>) => print([x, g]);
  const there = Object.fromEntries((doc?.items ?? []).map((x) => [x.d.id, { p: print(x.d), at: x.at }]));
  const now2 = face(t, gone);
  return {
    list: out,
    ledger: { t, gone },
    changedHere: list.length !== out.length || out.some((x) => ledger.t[x.id]?.p !== t[x.id].p),
    changedThere: !doc || face(there, doc.gone) !== now2,
  };
}
export const cloudDoc = (list: CloudItem[], ledger: Ledger): CloudDoc => ({ v: 1, items: list.map((d) => ({ at: ledger.t[d.id].at, d })), gone: ledger.gone });
