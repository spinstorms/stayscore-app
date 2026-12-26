import React, { useEffect } from 'react';
import { Platform, StyleSheet } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { useSafeAreaInsets } from '../../lib/safeArea';

/**
 * The safe area a full-screen view in this screen really has, which is what Apple's map keeps clear for its Maps logo
 * and Legal link: on iPhone it includes the tab bar (the app-wide useSafeAreaInsets only has the home indicator), so
 * an inset worked out from the window's numbers put Legal ~50 pt too high, out over the map (QA 12 Dec, shot 22). A
 * SafeAreaProvider measures its own native view, so one laid over the whole screen reports the screen's safe area.
 */
let measured: { top: number; bottom: number } | null = null;

/** the screen's own safe area top / bottom as last measured (null before the probe has reported) */
export function mapKitSafeArea(): { top: number; bottom: number } | null {
  return measured;
}

function Report({ onChange }: { onChange: (v: { top: number; bottom: number }) => void }) {
  const s = useSafeAreaInsets();
  useEffect(() => {
    if (measured && measured.top === s.top && measured.bottom === s.bottom) return;
    measured = { top: s.top, bottom: s.bottom };
    onChange(measured);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [s.top, s.bottom]);
  return null;
}

/** put it in the screen that holds the full-screen map; onChange fires when the numbers change */
export function MapKitSafeProbe({ onChange }: { onChange: (v: { top: number; bottom: number }) => void }) {
  if (Platform.OS !== 'ios') return null;
  return (
    <SafeAreaProvider style={StyleSheet.absoluteFill} pointerEvents="none">
      <Report onChange={onChange} />
    </SafeAreaProvider>
  );
}
