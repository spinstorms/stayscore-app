/** one stay as the planner shows it */
export type PlannedStay = { id: string; checkIn: string; checkOut: string };
const DAY = 86400000;
const at = (iso: string) => Date.parse(`${iso}T00:00:00Z`);
const between = (a: string, b: string) => Math.round((at(b) - at(a)) / DAY);

/**
 * Puts one hotel on the dates picked in the calendar (Oliver, 31 Dec 2026: "easily adjust the dates on the hotels without having to
 * press forwards and backwards"). A trip is one hotel after another, so: this hotel gets exactly the days picked, the hotels that
 * start on or after them follow it with their own number of nights, and the one before ends the morning this one starts.
 * `before` is that hotel when its nights had to change. Hotels booked with days between them keep those days: `gaps` (lib/tripGaps.ts).
 */
export function placeStay(stays: PlannedStay[], id: string, checkIn: string, checkOut: string): { startDate: string; order: string[]; nights: Record<string, number>; gaps: Record<string, number>; before: { id: string; checkOut: string } | null } | null {
  const me = stays.find((s) => s.id === id);
  if (!me || !(between(checkIn, checkOut) >= 1)) return null;
  const plus = (iso: string, n: number) => new Date(at(iso) + n * DAY).toISOString().slice(0, 10);
  const others = stays.filter((s) => s.id !== id);
  const earlier = others.filter((s) => s.checkIn < checkIn);
  const later = others.filter((s) => !earlier.includes(s));
  // had days to itself before it: it stands on its own date, not behind the hotel before
  const apart = new Set(stays.filter((s, i) => i > 0 && s.checkIn > stays[i - 1].checkOut).map((s) => s.id));
  const nights: Record<string, number> = {};
  const gaps: Record<string, number> = {};
  for (const s of others) nights[s.id] = Math.max(1, between(s.checkIn, s.checkOut));
  nights[id] = between(checkIn, checkOut);
  const startDate = earlier.length ? earlier[0].checkIn : checkIn;
  let before: { id: string; checkOut: string } | null = null;
  let day = startDate;
  const follow = (s: PlannedStay) => {
    if (apart.has(s.id) && s.checkIn > day) {
      gaps[s.id] = between(day, s.checkIn);
      day = s.checkIn;
    }
  };
  earlier.forEach((s, i) => {
    // where it starts once a hotel that stood before it has moved away
    if (i) follow(s);
    const ends = plus(day, nights[s.id]);
    if (i < earlier.length - 1) {
      day = ends;
      return;
    }
    const n = between(day, checkIn);
    if (apart.has(id) && checkIn >= ends) {
      if (checkIn > ends) gaps[id] = between(ends, checkIn);
    } else if (n >= 1) {
      if (n !== nights[s.id]) before = { id: s.id, checkOut: checkIn };
      nights[s.id] = n;
    }
  });
  day = checkOut;
  for (const s of later) {
    follow(s);
    day = plus(day, nights[s.id]);
  }
  return { startDate, order: [...earlier.map((s) => s.id), id, ...later.map((s) => s.id)], nights, gaps, before };
}
