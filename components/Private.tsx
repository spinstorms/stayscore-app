/**
 * <Private> masks a price or booking reference while the foldable is partly closed (see lib/privacyFold.ts).
 * There's no blur library in the app, so the content fades out and soft rounded bars of the same width fade in over
 * it, led by a small lock, like a redacted line. The content keeps its space, so nothing on the screen jumps.
 * Open the phone fully and the real numbers fade back.
 */
import { Ionicons } from '@expo/vector-icons';
import React, { useEffect, useRef, useState } from 'react';
import { Animated, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { t } from '../lib/i18n';
import { usePrivacyFold } from '../lib/privacyFold';
import { useThemeColors } from '../lib/theme';

export function Private({
  children,
  style,
  onDark,
  align = 'left',
  off = false,
}: {
  children: React.ReactNode;
  style?: StyleProp<ViewStyle>;
  /** sitting on a photo or a dark card: light bars instead of the theme's ink */
  onDark?: boolean;
  /** which side the bars hug when the box is wider than the text (right for price columns) */
  align?: 'left' | 'right' | 'center';
  /** nothing private in it right now (e.g. "Check prices" instead of a total): never masked */
  off?: boolean;
}) {
  const fold = usePrivacyFold();
  const hidden = fold.hidden && !off;
  const { isDark, colors } = useThemeColors();
  const fade = useRef(new Animated.Value(hidden ? 1 : 0)).current;
  const [box, setBox] = useState({ w: 0, h: 0 });

  useEffect(() => {
    Animated.timing(fade, { toValue: hidden ? 1 : 0, duration: 280, useNativeDriver: true }).start();
  }, [hidden, fade]);

  const light = onDark ?? isDark;
  const bar = light ? 'rgba(255,255,255,0.30)' : colors.inkPrimary + '26';
  const lock = light ? 'rgba(255,255,255,0.85)' : colors.inkSecondary;
  // bars sized to the line: big prices get chunky bars, small print gets slim ones
  const barH = Math.max(7, Math.min(22, Math.round(box.h * 0.46)));
  const lockSize = Math.max(11, Math.min(18, Math.round(barH * 0.95)));
  const room = Math.max(0, box.w - lockSize - 6);
  // two or three bars of uneven length read as text rather than a solid block
  const widths = room < 40 ? [room] : room < 110 ? [room * 0.62, room * 0.3] : [room * 0.44, room * 0.22, room * 0.26];

  return (
    <View
      style={style}
      onLayout={(e) => {
        const { width, height } = e.nativeEvent.layout;
        if (Math.abs(width - box.w) > 1 || Math.abs(height - box.h) > 1) setBox({ w: width, h: height });
      }}
      accessible={hidden ? true : undefined}
      accessibilityLabel={hidden ? t('Hidden while the phone is partly closed') : undefined}
    >
      <Animated.View
        style={{ opacity: fade.interpolate({ inputRange: [0, 1], outputRange: [1, 0] }) }}
        importantForAccessibility={hidden ? 'no-hide-descendants' : 'auto'}
        accessibilityElementsHidden={hidden}
        pointerEvents={hidden ? 'none' : 'auto'}
      >
        {children}
      </Animated.View>
      {box.w > 0 ? (
        <Animated.View
          pointerEvents="none"
          style={[
            StyleSheet.absoluteFill,
            s.mask,
            { opacity: fade, justifyContent: align === 'right' ? 'flex-end' : align === 'center' ? 'center' : 'flex-start' },
          ]}
        >
          <Ionicons name="lock-closed" size={lockSize} color={lock} />
          {widths.map((w, i) => (
            <View key={i} style={{ width: Math.max(10, Math.round(w)), height: barH, borderRadius: barH / 2, backgroundColor: bar }} />
          ))}
        </Animated.View>
      ) : null}
    </View>
  );
}

const s = StyleSheet.create({
  mask: { flexDirection: 'row', alignItems: 'center', gap: 4, overflow: 'hidden' },
});
