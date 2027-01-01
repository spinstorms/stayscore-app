import React, { useEffect, useRef } from 'react';
import { Platform, StyleSheet } from 'react-native';
import { SafeAreaListener } from 'react-native-safe-area-context';
import { settle } from '../../lib/settle';

/**
 * The safe area a full-screen view in this screen really has, which is what Apple's map keeps clear for its Maps logo
 * and Legal link: on iPhone it includes the tab bar (the app-wide useSafeAreaInsets only has the home indicator), so
 * an inset worked out from the window's numbers put Legal ~50 pt too high, out over the map (QA 12 Dec, shot 22). The
 * listener measures its own native view, so one laid over the whole screen reports the screen's safe area.
 *
 * NEVER a SafeAreaProvider here, and never the numbers as they come. While iOS slides or zooms a page in, the view's
 * place changes by a hair on every frame: 50 reports at 60 a second, about twice that on a Pro iPhone. Each one redrew the
 * map page, and after 50 redraws in a row React gives up with "Maximum update depth exceeded": opening the map closed the
 * app for people on an iPhone 17 Pro and Pro Max (31 Dec 2026 and 1 Jan 2027). So: no state, whole points, once at rest.
 */
let measured: { top: number; bottom: number } | null = null;

/** the screen's own safe area top / bottom as last measured (null before the probe has reported) */
export function mapKitSafeArea(): { top: number; bottom: number } | null {
  return measured;
}

/** put it in the screen that holds the full-screen map; onChange fires once the numbers have come to rest and changed */
export function MapKitSafeProbe({ onChange }: { onChange: (v: { top: number; bottom: number }) => void }) {
  const tell = useRef(onChange);
  useEffect(() => { tell.current = onChange; }, [onChange]);
  const rest = useRef<ReturnType<typeof settle> | null>(null);
  useEffect(() => () => rest.current?.stop(), []);
  if (Platform.OS !== 'ios') return null;
  return (
    <SafeAreaListener
      style={StyleSheet.absoluteFill}
      pointerEvents="none"
      onChange={({ insets }) => {
        rest.current ??= settle((top, bottom) => {
          // the same numbers stay the same object: a page that has them already does not redraw
          if (!measured || measured.top !== top || measured.bottom !== bottom) measured = { top, bottom };
          tell.current(measured);
        });
        rest.current.next(insets.top, insets.bottom);
      }}
    />
  );
}
