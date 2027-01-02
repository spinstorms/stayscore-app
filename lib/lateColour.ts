/**
 * How late a flight is, for its colour (Oliver's one rule of 11 Dec, lib/flightColors.ts): until it has gone how late it leaves, once it is
 * up how late it LANDS. FR 9887 on 1 Jan 2027 left on time and landed 19 minutes late: amber on its own page, green on the watch.
 * The same as LandsLate in targets/widgets/StayOddsSnapshot.swift and in the Android watch and phone code.
 */
const clock = (v?: string | null) => {
  const m = /(\d{1,2}):(\d{2})/.exec(v ?? '');
  return m ? +m[1] * 60 + +m[2] : null;
};

export interface LateTimes { delayMin?: number | null; arriveLocal?: string | null; arriveWas?: string | null; liveKnown?: boolean }

/** minutes, the short way round midnight; 0 or more */
export function landsLateBy(lt: LateTimes): number {
  const now = clock(lt.arriveLocal), was = clock(lt.arriveWas);
  if (now == null) return Math.max(0, lt.delayMin ?? 0);
  if (was == null) return lt.liveKnown ? 0 : Math.max(0, lt.delayMin ?? 0);
  return Math.max(0, ((((now - was + 720) % 1440) + 1440) % 1440) - 720);
}

/** `up`: it has left, or is down again */
export const lateForColour = (lt: LateTimes, up: boolean): number => (up ? landsLateBy(lt) : Math.max(0, lt.delayMin ?? 0));
