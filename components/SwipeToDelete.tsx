import { Ionicons } from '@expo/vector-icons';
import React, { useMemo, useRef } from 'react';
import { Animated, Dimensions, PanResponder, StyleSheet, Text, View } from 'react-native';
import { mediumImpact } from '../lib/haptics';

/**
 * Swipe a row left to delete it in one go, like archiving a message. Past ~40% of the width it goes;
 * short of that it springs back. Built on React Native's own gestures (no extra native module).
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
  const width = useRef(Dimensions.get('window').width);
  const armed = useRef(false);

  const responder = useMemo(
    () =>
      PanResponder.create({
        onMoveShouldSetPanResponder: (_e, g) => enabled && g.dx < -12 && Math.abs(g.dx) > Math.abs(g.dy) * 1.6,
        onMoveShouldSetPanResponderCapture: (_e, g) => enabled && g.dx < -18 && Math.abs(g.dx) > Math.abs(g.dy) * 2,
        onPanResponderTerminationRequest: () => false,
        onPanResponderMove: (_e, g) => {
          const dx = Math.min(0, g.dx);
          x.setValue(dx);
          const past = -dx > width.current * 0.4;
          if (past !== armed.current) {
            armed.current = past;
            if (past) mediumImpact();
          }
        },
        onPanResponderRelease: (_e, g) => {
          if (-g.dx > width.current * 0.4 || g.vx < -1.2) {
            Animated.timing(x, { toValue: -width.current, duration: 160, useNativeDriver: true }).start(() => {
              onDelete();
              x.setValue(0);
            });
          } else {
            Animated.spring(x, { toValue: 0, useNativeDriver: true, bounciness: 6 }).start();
          }
          armed.current = false;
        },
        onPanResponderTerminate: () => {
          Animated.spring(x, { toValue: 0, useNativeDriver: true }).start();
          armed.current = false;
        },
      }),
    [enabled, onDelete, x]
  );

  const bgOpacity = x.interpolate({ inputRange: [-80, -10, 0], outputRange: [1, 0.3, 0], extrapolate: 'clamp' });
  return (
    <View style={{ alignSelf: 'stretch' }}>
      <Animated.View style={[StyleSheet.absoluteFill, styles.bg, { opacity: bgOpacity }]} pointerEvents="none">
        <Ionicons name="trash" size={18} color="#FFFFFF" />
        <Text style={styles.bgText}>{label}</Text>
      </Animated.View>
      <Animated.View style={{ transform: [{ translateX: x }] }} {...responder.panHandlers}>
        {children}
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  bg: {
    backgroundColor: '#DC2626',
    borderRadius: 18,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'flex-end',
    gap: 6,
    paddingRight: 20,
    marginVertical: 4,
  },
  bgText: { color: '#FFFFFF', fontWeight: '900', fontSize: 14 },
});
