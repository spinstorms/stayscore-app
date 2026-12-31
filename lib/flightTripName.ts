/**
 * The name to show under one flight. A trip made by its first flight is called "Helsinki to Bangkok"; another flight that joins
 * it later (the same dates) was then shown as Helsinki to Bangkok too, under LHR → MEX (30 Dec 2026). A name somebody gave
 * their trip always stays. `own`: this flight's two towns; `isTown`: a town with an airport we know.
 */
export function flightTripName(name: string, own: [string, string] | null, isTown: (x: string) => boolean, to = 'to'): string {
  if (!own) return name;
  const word = name.includes(` ${to} `) ? ` ${to} ` : ' to ';
  const ends = name.trim().split(word);
  return ends.length === 2 && isTown(ends[0].trim()) && isTown(ends[1].trim()) ? own.join(word) : name;
}

/** A trip named after its flight ("London to Bangkok") takes the new flight's name when that flight is changed, replaced or
 * removed; null when the name stays, as it does for any name somebody chose. */
export function nameAfterChange(name: string, was: [string, string], now: [string, string], to = 'to'): string | null {
  if (![...was, ...now].every((x) => x.trim())) return null;
  const word = [` ${to} `, ' to '].find((w) => name.trim() === was.join(w));
  const next = word ? now.join(word) : null;
  return next && next !== name.trim() ? next : null;
}
