import { Ionicons } from '@expo/vector-icons';
import React, { useMemo, useRef, useState } from 'react';
import { Animated, PanResponder, Pressable, StyleSheet, View } from 'react-native';
import { Text } from '../lib/TText';
import { lightImpact, mediumImpact } from '../lib/haptics';
import { t } from '../lib/i18n';

/** how far the row slides to show its red button */
const OPEN = 104;

/**
 * Swipe a row left to show a red Delete button; nothing goes until that button is tapped (retest 12 Dec: one swipe
 * deleted a flight at once). Swiping back, or tapping the row, closes it again. Built on React Native's own gestures.
 */
export default function SwipeToDelete({
  children,
  onDelete,
  label = 'Delete',
  enabled = true,
}: {
  children: React.ReactNode;
  onDelete: () => void;
  label?: string;
  enabled?: boolean;
}) {
  const x = useRef(new Animated.Value(0)).current;
  const openRef = useRef(false);
  const [open, setOpen] = useState(false);
  const settle = (to: boolean) => {
    openRef.current = to;
    setOpen(to);
    Animated.spring(x, { toValue: to ? -OPEN : 0, useNativeDriver: true, bounciness: 4 }).start();
  };

  const responder = useMemo(
    () =>
      PanResponder.create({
        onMoveShouldSetPanResponder: (_e, g) =>
          enabled && Math.abs(g.dx) > 12 && Math.abs(g.dx) > Math.abs(g.dy) * 1.6 && (g.dx < 0 || openRef.current),
        onPanResponderTerminationRequest: () => false,
        onPanResponderMove: (_e, g) => {
          const start = openRef.current ? -OPEN : 0;
          // a little give past the button, but it never runs off the screen
          const raw = start + g.dx;
          x.setValue(Math.max(-OPEN - 30, Math.min(0, raw)));
        },
        onPanResponderRelease: (_e, g) => {
          const start = openRef.current ? -OPEN : 0;
          const end = start + g.dx;
          const shouldOpen = g.vx < -0.6 || (g.vx <= 0.6 && end < -OPEN / 2);
          if (shouldOpen && !openRef.current) mediumImpact();
          settle(shouldOpen);
        },
        onPanResponderTerminate: () => settle(openRef.current),
      }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [enabled, x]
  );

  const btnOpacity = x.interpolate({ inputRange: [-OPEN, -20, 0], outputRange: [1, 0.4, 0], extrapolate: 'clamp' });
  return (
    <View style={{ alignSelf: 'stretch' }}>
      <Animated.View style={[StyleSheet.absoluteFill, styles.bg, { opacity: btnOpacity }]} pointerEvents={open ? 'box-none' : 'none'}>
        <Pressable
          onPress={() => {
            lightImpact();
            settle(false);
            onDelete();
          }}
          accessibilityRole="button"
          accessibilityLabel={label}
          style={styles.btn}
          hitSlop={6}
        >
          <Ionicons name="trash" size={20} color="#FFFFFF" />
          <Text style={styles.bgText}>{label}</Text>
        </Pressable>
      </Animated.View>
      <Animated.View style={{ transform: [{ translateX: x }] }} {...responder.panHandlers}>
        {children}
        {/* while open, a tap on the row closes it instead of opening the row */}
        {open ? <Pressable style={StyleSheet.absoluteFill} onPress={() => settle(false)} accessibilityLabel={t('Close')} /> : null}
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  bg: {
    flexDirection: 'row',
    alignItems: 'stretch',
    justifyContent: 'flex-end',
    marginVertical: 4,
  },
  btn: {
    width: OPEN - 8,
    backgroundColor: '#DC2626',
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
  },
  bgText: { color: '#FFFFFF', fontWeight: '900', fontSize: 13.5 },
});
