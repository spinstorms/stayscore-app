import { GoogleMaps } from 'expo-maps';
import { forwardRef, useEffect, useImperativeHandle, useRef, useState, useSyncExternalStore, type ComponentProps } from 'react';
import { Platform, View } from 'react-native';

/**
 * Every Google map in the Android app is drawn through here, never `GoogleMaps.View` directly (29 Dec 2026).
 *
 * The map library starts Google Maps once for the whole app, from the first map on show. When that map went away before the
 * start had finished (a page left quickly, or a map drawn again for a new screen size) the library marked the start as failed
 * and never tried again: every map stayed black until the app was closed (maps-compose 6.10, GoogleMapsInitializer: the
 * cancelled coroutine lands in its `catch`). So the start now belongs to a tiny map of its own at the foot of the app, which
 * nothing takes away, and the real maps wait the tenth of a second it needs to go first.
 */
const HOLD_MS = 120;
const GIVE_UP_MS = 1500;
const KEEP_MS = 30_000;

let phase: 'off' | 'starting' | 'ready' = Platform.OS === 'android' ? 'off' : 'ready';
const listeners = new Set<() => void>();
const subscribe = (f: () => void) => {
  listeners.add(f);
  return () => void listeners.delete(f);
};
const setPhase = (p: typeof phase) => {
  if (phase === 'ready' || phase === p) return;
  phase = p;
  listeners.forEach((f) => f());
};
const usePhase = () => useSyncExternalStore(subscribe, () => phase, () => phase);

/** In the root layout, under every page. Draws nothing until the first map is wanted, and goes once Google Maps is up. */
export function GoogleMapsStarter() {
  const now = usePhase();
  const [done, setDone] = useState(Platform.OS !== 'android');
  const hold = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => {
    if (done || now === 'off') return;
    const give = setTimeout(() => setPhase('ready'), GIVE_UP_MS);
    const end = setTimeout(() => setDone(true), KEEP_MS);
    return () => {
      clearTimeout(give);
      clearTimeout(end);
    };
    // once, from the first map: the phase moving on to ready must not start the clock again
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [done, now === 'off']);
  useEffect(() => () => void (hold.current && clearTimeout(hold.current)), []);
  if (done || now === 'off') return null;
  return (
    <View
      pointerEvents="none"
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={{ position: 'absolute', left: 0, bottom: 0, width: 2, height: 2, opacity: 0.01 }}
      onLayout={() => {
        hold.current ??= setTimeout(() => setPhase('ready'), HOLD_MS);
      }}
    >
      <GoogleMaps.View style={{ width: 2, height: 2 }} />
    </View>
  );
}

type Props = ComponentProps<typeof GoogleMaps.View>;

export const GoogleMapView = forwardRef<GoogleMaps.MapView, Props>(function GoogleMapView(props, ref) {
  const ready = usePhase() === 'ready';
  const real = useRef<GoogleMaps.MapView | null>(null);
  // a move asked for in that first moment is not lost: the last one is made when the map arrives
  const waiting = useRef<Parameters<GoogleMaps.MapView['setCameraPosition']>[0]>(undefined);
  useEffect(() => setPhase('starting'), []);
  useImperativeHandle(
    ref,
    () => ({
      setCameraPosition: async (c) => {
        if (real.current) await real.current.setCameraPosition(c);
        else waiting.current = c;
      },
      selectMarker: async (id, options) => {
        await real.current?.selectMarker(id, options);
      },
    }),
    [],
  );
  useEffect(() => {
    if (!ready || !waiting.current) return;
    const c = waiting.current;
    waiting.current = undefined;
    real.current?.setCameraPosition(c).catch(() => {});
  }, [ready]);
  if (!ready) return <View style={props.style} />;
  return <GoogleMaps.View {...props} ref={real} />;
});
