import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Platform, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { CoverInsets } from './types';

/**
 * The window's safe area where it overlaps this map, which is the part Apple's map keeps clear when it places its
 * camera (see appleCameraForView). Put `ref` and `onLayout` on the map's container. Null until measured, and always
 * null on Android, where the map uses the whole view.
 */
export function useMapSafeArea() {
  const ref = useRef<React.ComponentRef<typeof View>>(null);
  const insets = useSafeAreaInsets();
  const win = useWindowDimensions();
  const [frame, setFrame] = useState<{ x: number; y: number; w: number; h: number } | null>(null);
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);
  const onLayout = useCallback(() => {
    if (Platform.OS !== 'ios') return;
    const measure = () =>
      ref.current?.measureInWindow((x, y, w, h) => {
        if (!(w > 0 && h > 0)) return;
        setFrame((f) => (f && Math.abs(f.x - x) < 1 && Math.abs(f.y - y) < 1 && Math.abs(f.w - w) < 1 && Math.abs(f.h - h) < 1 ? f : { x, y, w, h }));
      });
    // now, and again once a sheet has finished sliding in
    timers.current.forEach(clearTimeout);
    timers.current = [setTimeout(measure, 16), setTimeout(measure, 550)];
  }, []);
  useEffect(() => () => timers.current.forEach(clearTimeout), []);
  const safe = useMemo<CoverInsets | null>(() => {
    if (Platform.OS !== 'ios' || !frame) return null;
    const clamp = (v: number, max: number) => Math.max(0, Math.min(max, Math.round(v)));
    return {
      top: clamp(insets.top - frame.y, frame.h),
      right: clamp(frame.x + frame.w - (win.width - insets.right), frame.w),
      bottom: clamp(frame.y + frame.h - (win.height - insets.bottom), frame.h),
      left: clamp(insets.left - frame.x, frame.w),
    };
  }, [frame, insets.top, insets.right, insets.bottom, insets.left, win.width, win.height]);
  /** changes only when the numbers do: put it in memo keys */
  const safeKey = safe ? `${safe.top},${safe.right},${safe.bottom},${safe.left}` : '';
  return { ref, onLayout, safe, safeKey };
}
