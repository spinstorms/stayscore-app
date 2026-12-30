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
