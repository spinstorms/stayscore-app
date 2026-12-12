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
