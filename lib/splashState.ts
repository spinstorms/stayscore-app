import { useEffect, useState } from 'react';

/**
 * Whether the launch splash (components/StayOddsSplashOverlay) is still on screen. The splash is dark navy in Light
 * and Dark mode alike, so screens behind it hold a light status bar until it has gone (QA 12 Dec 2026: the clock was
 * dark on the navy splash in Light mode). With view-controller-based status bars on iOS only the screens' own
 * `statusBarStyle` counts, so lib/useScreenStatusBar reads this.
 */
let visible = true;
const listeners = new Set<(v: boolean) => void>();

export function setSplashVisible(v: boolean) {
  if (visible === v) return;
  visible = v;
  listeners.forEach((l) => l(v));
}

type SplashMoment = 'keyGone' | 'leaving';
const passed = new Set<SplashMoment>();
const waiting = new Map<() => void, SplashMoment>();

/** 'keyGone': the native key splash has gone and our splash is showing. 'leaving': our splash starts to fade. */
export function markSplash(moment: SplashMoment) {
  if (passed.has(moment)) return;
  passed.add(moment);
  [...waiting].forEach(([run, m]) => {
    if (m !== moment) return;
    waiting.delete(run);
    run();
  });
}

/** Runs once at that moment of the splash, or straight away if it has passed. Returns a way to cancel. */
export function whenSplash(moment: SplashMoment, run: () => void): () => void {
  if (passed.has(moment)) {
    run();
    return () => undefined;
  }
  waiting.set(run, moment);
  return () => {
    waiting.delete(run);
  };
}

export function useSplashVisible(): boolean {
  const [v, setV] = useState(visible);
  useEffect(() => {
    setV(visible);
    listeners.add(setV);
    return () => {
      listeners.delete(setV);
    };
  }, []);
  return v;
}
