export interface RouteNumber { flight: string; /** where it stops on the way ("SIN") */ via: string | null }
/** "BA11 QF2 QF32/SIN" as [["BA", [...]], ["QF", [...]]], in the order they come */
export function groupNumbers(text?: string | null): [string, RouteNumber[]][] {
  const by = new Map<string, RouteNumber[]>();
  for (const x of (text || '').split(' ')) {
    const [flight, ...stops] = x.split('/');
    if (!/^[A-Z0-9]{2}\d{1,4}$/.test(flight)) continue;
    const c = flight.slice(0, 2);
    by.set(c, [...(by.get(c) ?? []), { flight, via: stops.filter(Boolean).join(', ') || null }]);
  }
  return [...by];
}
