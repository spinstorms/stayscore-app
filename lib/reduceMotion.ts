import { useEffect, useState } from 'react';
import { AccessibilityInfo } from 'react-native';

/**
 * Whether the phone's Reduce Motion (iOS) or Remove animations (Android) setting is on, kept up to date.
 * Looping and self-moving animations stop when it is (Oliver 17 Dec 2026: "more accessibility features").
 */
let cached = false;
AccessibilityInfo.isReduceMotionEnabled?.()
  .then((v) => (cached = !!v))
  .catch(() => undefined);

export function useReduceMotion(): boolean {
  const [on, setOn] = useState(cached);
  useEffect(() => {
    let alive = true;
    AccessibilityInfo.isReduceMotionEnabled?.()
      .then((v) => alive && setOn((cached = !!v)))
      .catch(() => undefined);
    const sub = AccessibilityInfo.addEventListener?.('reduceMotionChanged', (v: boolean) => setOn((cached = !!v)));
    return () => {
      alive = false;
      sub?.remove?.();
    };
  }, []);
  return on;
}
