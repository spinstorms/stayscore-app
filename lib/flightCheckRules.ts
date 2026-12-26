/** What "Check my flights" (Settings) makes of an answer, kept apart so it can be tested without a phone or a paid lookup. */
export interface CheckLeg { fromCode?: string; toCode?: string; departTime?: string; arriveTime?: string }
export interface CheckAnswer {
  fromCode?: string | null;
  toCode?: string | null;
  departTime?: string | null;
  arriveTime?: string | null;
  /** one number, two flights (QF1 is Sydney to Singapore, then Singapore to London) */
  legs?: { fromCode?: string | null; toCode?: string | null; departTime?: string | null; arriveTime?: string | null }[];
}
export type Compared =
  | { kind: 'same'; dep: string; arr: string | null }
  | { kind: 'times'; dep: string; arr: string | null }
  | { kind: 'route'; from: string; to: string }
  | { kind: 'none' };

const hm = (v?: string | null) => {
  const m = /^(\d{1,2}):(\d{2})/.exec((v || '').trim());
  return m ? `${m[1].padStart(2, '0')}:${m[2]}` : null;
};
const up = (v?: string | null) => (v || '').trim().toUpperCase();

export function compareFlight(saved: CheckLeg, a: CheckAnswer | null | undefined): Compared {
  if (!a) return { kind: 'none' };
  const from = up(saved.fromCode);
  const to = up(saved.toCode);
  const mine = [a, ...(a.legs || [])].find((x) => up(x.fromCode) === from && up(x.toCode) === to);
  if (!mine) return up(a.fromCode) && up(a.toCode) ? { kind: 'route', from: up(a.fromCode), to: up(a.toCode) } : { kind: 'none' };
  const dep = hm(mine.departTime);
  const arr = hm(mine.arriveTime);
  if (!dep) return { kind: 'none' };
  const myArr = hm(saved.arriveTime);
  const same = dep === hm(saved.departTime) && (!arr || !myArr || arr === myArr);
  return { kind: same ? 'same' : 'times', dep, arr };
}
