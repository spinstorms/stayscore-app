import { usePathname, useRouter } from 'expo-router';
import { useEffect, useRef } from 'react';
import { Linking, Platform } from 'react-native';
import { opensOnFlights, readMainUse } from './mainUse';
import { routes } from './nav';
import { startedByAction } from './quickActions';

// once per cold start: the page tree is made again when the language changes
let done = false;

/** Opens the app on Flights for somebody who came for the flights (lib/mainUse.ts), behind the opening screen. Never over a link,
 *  a notification or the icon's menu: those know where they are going. */
export function useOpenOnFlights() {
  const router = useRouter();
  const path = usePathname();
  const now = useRef(path);
  useEffect(() => {
    now.current = path;
  }, [path]);
  useEffect(() => {
    if (done || Platform.OS === 'web') return;
    done = true;
    void Promise.all([readMainUse(), Linking.getInitialURL().catch(() => null)]).then(([use, url]) => {
      const go = (again: boolean) => {
        if (!opensOnFlights(use, { url, action: startedByAction(), path: now.current })) return;
        try {
          router.navigate(routes.flights() as never);
        } catch {
          // the pages aren't there yet: once more a moment later
          if (again) setTimeout(() => go(false), 600);
        }
      };
      go(true);
    });
  }, [router]);
}
