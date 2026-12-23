import { useEffect, useState } from 'react';
import { AccessibilityInfo } from 'react-native';

/**
 * Whether VoiceOver (iPhone, iPad) or TalkBack (Android) is on, kept up to date. Controls that fade away by themselves
 * stay on screen while it is: a screen reader can't find a button that isn't there (Oliver 23 Dec 2026).
 */
let cached = false;

export function useScreenReader(): boolean {
  const [on, setOn] = useState(cached);
  useEffect(() => {
    let alive = true;
    AccessibilityInfo.isScreenReaderEnabled?.()
      .then((v) => {
        cached = !!v;
        if (alive) setOn(cached);
      })
      .catch(() => undefined);
    const sub = AccessibilityInfo.addEventListener?.('screenReaderChanged', (v: boolean) => {
      cached = !!v;
      setOn(cached);
    });
    return () => {
      alive = false;
      sub?.remove?.();
    };
  }, []);
  return on;
}
