import React, { useCallback, useMemo, useRef, useState } from 'react';
import { Animated, PanResponder, Platform, Pressable, StyleSheet, View } from 'react-native';
import { lightImpact } from '../lib/haptics';
import { t } from '../lib/i18n';
import { Ionicons } from '../lib/SystemIcon';
import { Text } from '../lib/TText';

const WEB = Platform.OS === 'web';

/** swipe a flight left for Delete (Oliver 17 Dec); a long swipe asks straight away */
export function FlightSwipe({ children, onDelete, label, round = 20, fill }: { /** as tall as its room */ fill?: boolean;  children: React.ReactNode; onDelete: () => void; label: string; /** the corners of what slides away */ round?: number }) {
  const W = 96;
  const x = useRef(new Animated.Value(0)).current;
  const open = useRef(false);
  const [isOpen, setIsOpen] = useState(false);
  // on a card taller than the screen Delete stands beside the finger, not halfway down the card
  const [at, setAt] = useState<number | null>(null);
  const tall = useRef(0);
  const box = useRef<React.ComponentRef<typeof View>>(null);
  const del = useRef(onDelete);
  del.current = onDelete;
  const snap = useCallback(
    (to: number) => {
      open.current = to !== 0;
      setIsOpen(to !== 0);
      Animated.spring(x, { toValue: to, useNativeDriver: !WEB, bounciness: 0, speed: 22 }).start();
    },
    [x],
  );
  const pan = useMemo(() => {
    const wants = (_: unknown, g: { dx: number; dy: number }) => Math.abs(g.dx) > 12 && Math.abs(g.dx) > Math.abs(g.dy) * 1.6 && (g.dx < 0 || open.current);
    return PanResponder.create({
      onMoveShouldSetPanResponder: wants,
      onMoveShouldSetPanResponderCapture: wants,
      onPanResponderTerminationRequest: () => false,
      onPanResponderGrant: (e) => {
        const y = e.nativeEvent.pageY;
        if (tall.current > 260) box.current?.measureInWindow((_x, top) => setAt(Math.max(12, Math.min(tall.current - 84, y - top - 36))));
      },
      onPanResponderMove: (_, g) => x.setValue(Math.min(0, Math.max(-W * 2, (open.current ? -W : 0) + g.dx))),
      onPanResponderRelease: (_, g) => {
        const pos = (open.current ? -W : 0) + g.dx;
        if (pos < -W * 1.6) {
          snap(0);
          del.current();
        } else snap(g.vx < -0.35 || (g.vx < 0.35 && pos < -W / 2) ? -W : 0); // a quick flick is enough
      },
      onPanResponderTerminate: () => snap(open.current ? -W : 0),
    });
  }, [x, snap]);
  const shown = x.interpolate({ inputRange: [-24, -4], outputRange: [1, 0], extrapolate: 'clamp' });
  return (
    <View ref={box} collapsable={false} style={fill ? { flex: 1 } : undefined} onLayout={(e) => { tall.current = e.nativeEvent.layout.height; }}>
      <Animated.View style={[StyleSheet.absoluteFill, { flexDirection: 'row', justifyContent: 'flex-end', opacity: shown }]}>
        <Pressable
          onPress={() => {
            lightImpact();
            snap(0);
            del.current();
          }}
          accessibilityRole="button"
          accessibilityLabel={`${t('Delete')} ${label}`}
          style={({ pressed }) => ({ width: W - 8, borderRadius: round, backgroundColor: '#DC2626', alignItems: 'center', justifyContent: at == null ? 'center' : 'flex-start', paddingTop: at ?? 0, gap: 4, opacity: pressed ? 0.8 : 1 })}
        >
          <Ionicons name="trash" size={22} color="#FFFFFF" />
          <Text style={{ color: '#FFFFFF', fontSize: 14, lineHeight: 18, fontWeight: '900' }} maxFontSizeMultiplier={1.2} numberOfLines={1}>{t('Delete')}</Text>
        </Pressable>
      </Animated.View>
      <Animated.View style={[fill ? { flex: 1 } : null, { transform: [{ translateX: x }] }]} {...pan.panHandlers}>
        {children}
        {/* while Delete shows, a tap on the flight puts it back instead of opening it */}
        {isOpen ? <Pressable style={StyleSheet.absoluteFill} onPress={() => snap(0)} accessibilityRole="button" accessibilityLabel={t('Close')} /> : null}
      </Animated.View>
    </View>
  );
}
