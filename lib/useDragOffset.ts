import AsyncStorage from '@react-native-async-storage/async-storage';
import { useEffect, useMemo, useRef } from 'react';
import { Animated, PanResponder } from 'react-native';

export interface DragBounds {
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
}

/**
 * Lets a floating card be dragged anywhere on the map. The offset from where the card normally sits is saved
 * under `key`, so it stays where the user put it. Taps still reach the buttons inside: the drag only starts after
 * the finger moves a few points.
 */
export function useDragOffset(key: string, bounds: DragBounds) {
  const pan = useRef(new Animated.ValueXY({ x: 0, y: 0 })).current;
  const offset = useRef({ x: 0, y: 0 });
  const boundsRef = useRef(bounds);
  boundsRef.current = bounds;
  const clamp = (o: { x: number; y: number }) => {
    const b = boundsRef.current;
    return {
      x: Math.min(b.maxX, Math.max(b.minX, o.x)),
      y: Math.min(b.maxY, Math.max(b.minY, o.y)),
    };
  };

  useEffect(() => {
    AsyncStorage.getItem(key)
      .then((v) => {
        const o = v ? JSON.parse(v) : null;
        if (o && Number.isFinite(o.x) && Number.isFinite(o.y)) {
          offset.current = clamp(o);
          pan.setValue(offset.current);
        }
      })
      .catch(() => undefined);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, pan]);

  // the screen changed size (Duo folded / unfolded, iPad rotated): pull the card back on screen
  useEffect(() => {
    const c = clamp(offset.current);
    if (c.x !== offset.current.x || c.y !== offset.current.y) {
      offset.current = c;
      pan.setValue(c);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [bounds.minX, bounds.maxX, bounds.minY, bounds.maxY]);

  const responder = useMemo(
    () =>
      PanResponder.create({
        onMoveShouldSetPanResponder: (_e, g) => Math.abs(g.dx) + Math.abs(g.dy) > 6,
        onMoveShouldSetPanResponderCapture: (_e, g) => Math.abs(g.dx) + Math.abs(g.dy) > 6,
        onPanResponderMove: (_e, g) => {
          const b = boundsRef.current;
          // follows the finger, with a little give past the edges
          const x = offset.current.x + g.dx;
          const y = offset.current.y + g.dy;
          pan.setValue({
            x: Math.min(b.maxX + 20, Math.max(b.minX - 20, x)),
            y: Math.min(b.maxY + 20, Math.max(b.minY - 20, y)),
          });
        },
        onPanResponderRelease: (_e, g) => {
          offset.current = clamp({ x: offset.current.x + g.dx, y: offset.current.y + g.dy });
          Animated.spring(pan, { toValue: offset.current, useNativeDriver: false, friction: 7 }).start();
          void AsyncStorage.setItem(key, JSON.stringify(offset.current)).catch(() => undefined);
        },
        onPanResponderTerminationRequest: () => false,
      }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [key, pan]
  );

  return { panHandlers: responder.panHandlers, dragStyle: { transform: pan.getTranslateTransform() } };
}
