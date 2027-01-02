import type { LiveFlight } from './flightStatus';

const mins = (x: string | null | undefined) => (x && x.length >= 16 ? Date.parse(`${x.slice(0, 16)}:00Z`) / 60000 : null);

/**
 * How late a flight leaves and lands, in minutes, for the Lock Screen card and the Android notification. ONE landing rule, the same as
 * applyLiveTimes (lib/flightStatus.ts), which the watch and the widgets go by, and the server's live-activity-push (stages.ts, lateness).
 *
 * Minutes late landing (negative = early): the estimate when it differs from the timetable, else the arrival delay, else a 15+ min
 * late departure carried over. Leaving 15+ min late it never lands sooner than the timetable plus (that delay - 20), and never early,
 * unless the time is your own or worked out from where the plane really is.
 *
 * `landDue` is the trip's own landing on the clock where it lands. An answer with only the plane in it has no timetable landing when the
 * screen that asked did not say one, and the estimate then counted for nothing here: UA 607's card kept the timetable's 20:42 while the
 * watch, which goes by applyLiveTimes, said 20:56 from the plane (2 Jan 2027).
 */
export function landingLate(l: LiveFlight, landDue?: string | null): { delay: number; arrDelay: number; yours: boolean; moved: boolean } {
  // the real take-off time when there is one, as on the trip card and the widgets (the Lock Screen said "left 18:18"
  // while the widget said 18:27, Oliver 13 Dec)
  const actM = mins(l.depart.actual), schM = mins(l.depart.scheduled);
  const delay = actM != null && schM != null ? Math.max(0, Math.round(actM - schM)) : Math.max(0, Math.round(l.depart.delay ?? 0));
  const due = l.arrive.scheduled || landDue || null;
  const noArr = l.arrive.delay == null && (!l.arrive.estimated || l.arrive.estimated === l.arrive.scheduled);
  const estM = mins(l.arrive.estimated), dueM = mins(due);
  // more than 12 hours from the trip's own time is another flight's landing
  const estMin = estM != null && dueM != null && (l.arrive.scheduled || Math.abs(estM - dueM) <= 720) ? Math.round(estM - dueM) : null;
  const fromData = estMin != null && estMin !== 0 ? estMin : typeof l.arrive.delay === 'number' ? Math.round(l.arrive.delay) : noArr && delay >= 15 ? delay : 0;
  // a landing you set yourself counts to the minute, early or late, as in applyLiveTimes (the widgets moved by 3 minutes, the card didn't)
  const yours = l.arrive.by === 'you' && l.arrive.delay != null;
  // (a landing time worked out from the plane itself needs no floor either: it is what the plane is doing)
  const arrDelay = l.flightStatus !== 'landed' && delay >= 15 && !yours && l.arrive.by !== 'plane' ? Math.max(fromData, delay - 20, 0) : fromData;
  return { delay, arrDelay, yours, moved: Math.abs(arrDelay) >= (yours ? 1 : 5) };
}
