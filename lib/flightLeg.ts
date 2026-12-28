type Answer = { flightStatus: string | null; depart: { iata?: string | null }; arrive: { iata?: string | null } };

/** "SIN-LHR": which leg of a flight number this is */
export const legEnds = (leg?: { fromCode?: string | null; toCode?: string | null } | null): string | undefined =>
  /^[A-Z]{3}$/i.test(leg?.fromCode ?? '') && /^[A-Z]{3}$/i.test(leg?.toCode ?? '') ? `${leg?.fromCode}-${leg?.toCode}`.toUpperCase() : undefined;
/**
 * One number can be two flights in a day: QF1 is Sydney to Singapore, then Singapore to London. The answer for the first
 * leg gave London Singapore's landing time and terminal (28 Dec 2026), so an answer about another leg is no answer.
 */
export function rightLeg<T extends Answer>(l: T | null | undefined, ends?: string): T | null {
  if (!l) return null;
  const a = l.depart.iata?.toUpperCase(), b = l.arrive.iata?.toUpperCase();
  const [from, to] = (ends ?? '').split('-');
  if (from && a && a !== from) return null;
  // a diversion changes where it lands, and is still this flight
  if (to && b && b !== to && l.flightStatus !== 'diverted') return null;
  return l;
}
