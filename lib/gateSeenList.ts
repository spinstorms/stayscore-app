export type Seen = Record<string, { gate: string; was?: string; at: number }>;

/** the list with this gate in it; flights of over two days ago fall out */
export function gateSeen(all: Seen, flight: string, gate: string, now: number): Seen {
  const had = all[flight];
  const kept = Object.fromEntries(Object.entries(all).filter(([k, v]) => k === flight || now - v.at < 2 * 86400000));
  return { ...kept, [flight]: { gate, was: had && had.gate !== gate ? had.gate : had?.was === gate ? undefined : had?.was, at: now } };
}
