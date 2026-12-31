/**
 * Restarting into an update, safely. iOS throws React Native's drawing part away a few milliseconds before the app's own code
 * stops: a page still drawing at that moment closed the app (Oliver's Duo, 31 Dec 2026, 22:43; the same crash came up on the test
 * phones with a heavy page). So every page is taken down first, and the restart waits until nothing is being drawn.
 */
let clearing = false;
const told = new Set<() => void>();
const say = (on: boolean) => { clearing = on; told.forEach((f) => f()); };

/** true while the pages are down for a restart (app/_layout.tsx draws a plain page then) */
export const isClearing = (): boolean => clearing;
export function onClearing(f: () => void): () => void {
  told.add(f);
  return () => { told.delete(f); };
}

/** long enough for the last page's animations and timers to stop */
export const CLEAR_MS = 450;
/** takes the pages down, waits, then restarts. When the restart cannot be done the pages come back */
export async function restartInto(reload: () => Promise<void>, wait = CLEAR_MS): Promise<void> {
  if (clearing) return;
  say(true);
  try {
    await new Promise((done) => { setTimeout(done, wait); });
    await reload();
    // still here a while later: the restart never came
    setTimeout(() => say(false), 6000);
  } catch (e) {
    say(false);
    throw e;
  }
}
