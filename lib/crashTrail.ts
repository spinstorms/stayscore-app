/**
 * What led up to a crash (Oliver, 31 Dec 2026: "100% crash reports better"). A crash log says where the app gave up, not
 * where the person was. So the app keeps its last few steps in memory: the kind of page (never which hotel, trip or flight),
 * a sheet opening, the screen's shape and the fold. They leave the phone only when something goes wrong:
 *  - a crash in our own code: sent beside the crash, in the same session, as an error called "CrashTrail"
 *  - the phone closing the app with no report (out of memory): the steps are also kept on the phone, and the next opening
 *    sends them as "EndedSuddenly" when the app never got to the background first
 * As errors, not events: the free Expo plan only lets us read errors. Told on the privacy page (Crash and performance reports).
 */
export type Step = { at: number; what: string };
export type SavedTrail = { open: boolean; steps: Step[]; mb?: number; version?: string };

const KEEP = 14;
export const TRAIL_KEY = 'stayodds_crash_trail_v1';
const began = Date.now();
let steps: Step[] = [];

/** the pages' own names: "(tabs)/(explore)/hotel/[id]" is "hotel/[id]", so no hotel, trip or flight is ever in it */
export function pageName(segments: readonly string[]): string {
  const s = segments.filter((x) => !/^\(.*\)$/.test(x));
  return s.join('/') || 'home';
}

export function addStep(list: Step[], what: string, at: number): Step[] {
  // a screen that keeps changing shape is what we are after, so the same shape again counts; the same page twice does not
  if (list.length && list[list.length - 1].what === what) return list;
  return [...list, { at, what }].slice(-KEEP);
}

/** "home 12s > hotel/[id] 3s > shape 440x956 t59 b34 0s": each step and how long it lasted */
export function trailText(list: Step[], now: number): string {
  return list.map((s, i) => `${s.what} ${Math.max(0, Math.round(((list[i + 1]?.at ?? now) - s.at) / 1000))}s`).join(' > ');
}

export function noteStep(what: string): void {
  steps = addStep(steps, what, Date.now());
}

function memoryMb(): number | undefined {
  try {
    const h = (globalThis as { HermesInternal?: { getInstrumentedStats?: () => Record<string, number> } }).HermesInternal?.getInstrumentedStats?.();
    return h?.js_allocatedBytes ? Math.round(h.js_allocatedBytes / 1048576) : undefined;
  } catch {
    return undefined;
  }
}

/** what is kept on the phone for the next opening */
export const trailNow = (open: boolean, version?: string): SavedTrail => ({ open, steps, mb: memoryMb(), version });

export function report(name: 'CrashTrail' | 'EndedSuddenly', message: string): void {
  try {
    const { Observe } = require('expo-observe') as { Observe?: { reportError?: (e: Error) => void } };
    const e = new Error(message);
    e.name = name;
    e.stack = name; // one group of reports, not one for every line of ours
    Observe?.reportError?.(e);
  } catch {
    // a build without the reports
  }
}

let watching = false;
/** once, after expo-observe put its own catcher in: ours runs first, then hands the error on exactly as it came */
export function watchCrashes(): void {
  if (watching || typeof ErrorUtils === 'undefined') return;
  watching = true;
  try {
    // loading it puts Expo's own catcher in; without that the crash itself was never sent, only our steps (found 31 Dec 2026)
    require('expo-observe');
  } catch {
    // a build without the reports
  }
  const next = ErrorUtils.getGlobalHandler();
  ErrorUtils.setGlobalHandler((error, fatal) => {
    try {
      const now = Date.now();
      report('CrashTrail', `${fatal ? 'closed the app' : 'app carried on'}, open ${Math.round((now - began) / 1000)}s, ${memoryMb() ?? '?'} MB | ${trailText(steps, now)} | ${String((error as Error)?.message ?? error).slice(0, 120)}`);
    } catch {
      // never in the way of the real report
    }
    next?.(error, fatal);
  });
}

/** the last opening never reached the background: what to say about it, or null */
export function suddenEnd(raw: string | null): string | null {
  try {
    const s = JSON.parse(raw || 'null') as SavedTrail | null;
    if (!s?.open || !Array.isArray(s.steps) || !s.steps.length) return null;
    return `version ${s.version ?? '?'}, ${s.mb ?? '?'} MB | ${trailText(s.steps, s.steps[s.steps.length - 1].at)}`;
  } catch {
    return null;
  }
}
