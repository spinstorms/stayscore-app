import assert from 'node:assert/strict';
import { test } from 'node:test';
// @ts-ignore node's test runner needs the .ts extension
import { cloudDoc, mergeCloud, readCloudDoc, stamp } from '../cloudMerge.ts';

type F = { id: string; seat?: string };
/** a phone with its own storage; `cloud` is the one copy iCloud keeps */
class Phone {
  list: F[] = [];
  ledger: any = null;
  constructor(list: F[] = []) { this.list = list; }
  sync(cloud: { raw: string | null }, now: number) {
    const m = mergeCloud(this.list, stamp(this.list, this.ledger, now), readCloudDoc(cloud.raw), now);
    this.list = m.list as F[];
    this.ledger = m.ledger;
    if (m.changedThere) cloud.raw = JSON.stringify(cloudDoc(m.list, m.ledger));
    return m;
  }
  get ids() { return this.list.map((x) => x.id).sort().join(''); }
}
const f = (id: string, seat?: string): F => (seat ? { id, seat } : { id });

test('a new phone gets everything, and nothing is written when nothing changed', () => {
  const c = { raw: null as string | null };
  const a = new Phone([f('a'), f('b')]), b = new Phone();
  a.sync(c, 100); b.sync(c, 110);
  assert.equal(b.ids, 'ab');
  const m = a.sync(c, 120);
  assert.deepEqual([m.changedHere, m.changedThere], [false, false]);
});
test('adding, changing and deleting reach the other phone', () => {
  const c = { raw: null as string | null };
  const a = new Phone([f('a'), f('b')]), b = new Phone();
  a.sync(c, 100); b.sync(c, 110);
  b.list = [f('a', '1A'), f('c')];
  b.sync(c, 200); a.sync(c, 210);
  assert.equal(a.ids, 'ac');
  assert.equal(a.list.find((x) => x.id === 'a')?.seat, '1A');
});
test('both change offline and iCloud keeps only the last copy: nothing is lost', () => {
  const c = { raw: null as string | null };
  const a = new Phone([f('a')]), b = new Phone();
  a.sync(c, 100); b.sync(c, 110);
  const before = c.raw;
  const ca = { raw: before }, cb = { raw: before };
  a.list = [...a.list, f('x')]; a.sync(ca, 200);
  b.list = [...b.list, f('y')]; b.sync(cb, 210);
  c.raw = cb.raw; // a's copy was overwritten
  a.sync(c, 220); b.sync(c, 230);
  assert.equal(a.ids, 'axy');
  assert.equal(b.ids, 'axy');
});
test('the later edit wins, and both phones agree', () => {
  const c = { raw: null as string | null };
  const a = new Phone([f('a')]), b = new Phone();
  a.sync(c, 100); b.sync(c, 110);
  a.list = [f('a', '1A')]; b.list = [f('a', '2B')];
  a.sync(c, 200); b.sync(c, 210); a.sync(c, 220);
  assert.equal(a.list[0].seat, '2B');
  assert.equal(b.list[0].seat, '2B');
});
test('deleted stays deleted until it is added again', () => {
  const c = { raw: null as string | null };
  const a = new Phone([f('a'), f('b')]), b = new Phone();
  a.sync(c, 100); b.sync(c, 110);
  a.list = []; a.sync(c, 200); b.sync(c, 210);
  assert.equal(b.ids, '');
  b.list = [f('b')]; b.sync(c, 220); a.sync(c, 230);
  assert.equal(a.ids, 'b');
});
test('a phone restored from an old backup does not bring deleted flights back or lose any', () => {
  const c = { raw: null as string | null };
  const a = new Phone([f('a'), f('b')]);
  a.sync(c, 100);
  const old = new Phone([f('a'), f('b')]);
  a.list = [f('b'), f('c')]; a.sync(c, 200);
  old.sync(c, 300); a.sync(c, 310);
  assert.equal(old.ids, 'bc');
  assert.equal(a.ids, 'bc');
});
test('a broken copy in iCloud is ignored', () => {
  for (const raw of ['', '{', '{"v":2}', '{"v":1,"items":[null,{"at":"x"}]}']) {
    const c = { raw: raw as string | null };
    const a = new Phone([f('a')]);
    a.sync(c, 100);
    assert.equal(a.ids, 'a');
    assert.equal(readCloudDoc(c.raw)?.items.length, 1);
  }
});
test('a lifetime of flights fits (iCloud gives 1 MB)', () => {
  const list = Array.from({ length: 2000 }, (_, i) => ({ id: `BA${i}|2020-01-01|LHR|JFK`, number: `BA${i}`, date: '2020-01-01', from: 'London Heathrow', to: 'New York JFK', fromCode: 'LHR', toCode: 'JFK', departTime: '10:00', arriveTime: '13:00', mode: 'flight', source: 'Flighty', seat: '32A', aircraft: 'Boeing 777-300ER' }));
  const l = stamp(list, null, 1);
  assert.ok(JSON.stringify(cloudDoc(list, l)).length < 900_000);
});
