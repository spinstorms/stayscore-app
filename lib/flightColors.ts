/**
 * One meaning for flight colours everywhere (Oliver 11 Dec): the flight line, the plane, the status pill, the Live
 * Activity, the widgets and the Watch all say the same thing.
 *   green  on time (up to 14 minutes late, the airlines' own "on time")
 *   amber  a little late (15 to 44 minutes)
 *   red    very late (45 minutes or more) or cancelled
 * There's no separate "in the air" blue any more: being in the air isn't news, being late is. Green also means
 * "good" elsewhere in the app (live prices, open now), which fits. Brand orange stays for StayOdds itself (scores,
 * buttons), never for flight status, so it can't be mistaken for "late".
 * The same values are in targets/widgets/StayOddsLiveActivity.swift (LiveBrand.go / late / bad).
 */
export const FLIGHT_COLORS = {
  onTime: '#34C76F',
  late: '#FFA31A',
  veryLate: '#FF5147',
  /** the part of the route still to fly */
  ahead: '#3A3A3E',
} as const;

export const LATE_MIN = 15;
export const VERY_LATE_MIN = 45;

export function flightStatusColor(delayMinutes?: number | null, cancelled?: boolean): string {
  if (cancelled) return FLIGHT_COLORS.veryLate;
  const d = delayMinutes ?? 0;
  if (d >= VERY_LATE_MIN) return FLIGHT_COLORS.veryLate;
  if (d >= LATE_MIN) return FLIGHT_COLORS.late;
  return FLIGHT_COLORS.onTime;
}
