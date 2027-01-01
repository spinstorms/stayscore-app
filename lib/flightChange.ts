import { flightFromText } from './flightText';
import type { TransportLeg } from './tripExport';

/**
 * Changing a flight: is what was picked still the very flight that is there? Then there is nothing to look up or save.
 * `day` is the day that was TAPPED, passed in by whoever calls: read from the page it is still the old day at that moment, so a
 * new day looked like no change and the page shut without saving (1 Jan 2027).
 */
export function sameFlight(old: Pick<TransportLeg, 'carrier' | 'date' | 'fromCode' | 'toCode'>, now: { flight: string; day: string | null; part?: { from: string; to: string } | null }): boolean {
  return now.day === old.date
    && flightFromText(now.flight) === flightFromText(old.carrier || '')
    && (!now.part || (now.part.from === old.fromCode && now.part.to === old.toCode));
}
