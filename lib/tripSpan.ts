/**
 * When a trip's hotels start and end and how many nights they hold, with the hotels a person added themselves
 * (lib/ownStays.ts). A night booked twice counts once.
 */
type Stay = { checkIn?: string | null; checkOut?: string | null };
const DAY = 86400000;
const at = (iso: string) => Date.parse(`${iso}T12:00:00Z`);
const iso = (ms: number) => new Date(ms).toISOString().slice(0, 10);
const dated = (v?: string | null): v is string => !!v && /^\d{4}-\d{2}-\d{2}$/.test(v);

export function tripSpan(stops: (Stay & { checkIn: string; checkOut: string; nights: number })[], own: Stay[] = []): { start: string; end: string; nights: number } {
  const planned = new Set<string>();
  for (const s of stops) if (dated(s.checkIn)) for (let i = 0; i < s.nights; i++) planned.add(iso(at(s.checkIn) + i * DAY));
  const extra = new Set<string>();
  const good = own.filter((s): s is { checkIn: string; checkOut: string } => dated(s.checkIn) && dated(s.checkOut) && s.checkOut > s.checkIn);
  for (const s of good) for (let d = at(s.checkIn), n = 0; iso(d) < s.checkOut && n < 400; d += DAY, n++) if (!planned.has(iso(d))) extra.add(iso(d));
  const sort = (x: string[]) => x.filter(Boolean).sort();
  return {
    start: sort([stops[0]?.checkIn ?? '', ...good.map((s) => s.checkIn)])[0] ?? '',
    end: sort([stops[stops.length - 1]?.checkOut ?? '', ...good.map((s) => s.checkOut)]).pop() ?? '',
    nights: stops.reduce((a, s) => a + s.nights, 0) + extra.size,
  };
}
