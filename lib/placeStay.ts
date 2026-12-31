/** one stay as the planner shows it */
export type PlannedStay = { id: string; checkIn: string; checkOut: string };
const DAY = 86400000;
const at = (iso: string) => Date.parse(`${iso}T00:00:00Z`);
const between = (a: string, b: string) => Math.round((at(b) - at(a)) / DAY);

/**
 * Puts one hotel on the dates picked in the calendar (Oliver, 31 Dec 2026: "easily adjust the dates on the hotels without having to
 * press forwards and backwards"). A trip is one hotel after another, so: this hotel gets exactly the days picked, the hotels that
 * start on or after them follow it with their own number of nights, and the one before ends the morning this one starts.
 * `before` is that hotel when its nights had to change.
 */
export function placeStay(stays: PlannedStay[], id: string, checkIn: string, checkOut: string): { startDate: string; order: string[]; nights: Record<string, number>; before: { id: string; checkOut: string } | null } | null {
  const me = stays.find((s) => s.id === id);
  if (!me || !(between(checkIn, checkOut) >= 1)) return null;
  const others = stays.filter((s) => s.id !== id);
  const earlier = others.filter((s) => s.checkIn < checkIn);
  const later = others.filter((s) => !earlier.includes(s));
  const nights: Record<string, number> = {};
  for (const s of others) nights[s.id] = Math.max(1, between(s.checkIn, s.checkOut));
  nights[id] = between(checkIn, checkOut);
  const startDate = earlier.length ? earlier[0].checkIn : checkIn;
  let before: { id: string; checkOut: string } | null = null;
  if (earlier.length) {
    const last = earlier[earlier.length - 1];
    // where it starts once a hotel that stood before it has moved away
    let from = startDate;
    for (const s of earlier.slice(0, -1)) from = new Date(at(from) + nights[s.id] * DAY).toISOString().slice(0, 10);
    const n = between(from, checkIn);
    if (n >= 1) {
      if (n !== nights[last.id]) before = { id: last.id, checkOut: checkIn };
      nights[last.id] = n;
    }
  }
  return { startDate, order: [...earlier.map((s) => s.id), id, ...later.map((s) => s.id)], nights, before };
}
