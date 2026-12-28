import { readReduceMotion } from '../lib/reduceMotion';
import { Ionicons } from '../lib/SystemIcon';
import React, { useEffect, useRef } from 'react';
import { AccessibilityInfo, Animated, Easing, Platform, Pressable, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { dkTone } from '../lib/appearance';
import { lightImpact } from '../lib/haptics';
import { t } from '../lib/i18n';
import { Text } from '../lib/TText';
import { useThemeColors } from '../lib/theme';
import { TIPS, useTip, type TipIcon, type TipId } from '../lib/tips';

/**
 * A one-time tip in a soft glass card with a small moving picture of the gesture (a phone standing up like a tent,
 * opening like a book, or half closing). Shows once, at the moment `when` says, and goes for good on "Got it" or ✕.
 * See lib/tips.ts for the rules.
 */
export function TipBubble({
  tip,
  when = true,
  pointer = 'none',
  style,
}: {
  tip: TipId;
  /** the screen's own rule for this tip (a flight soon, a foldable...) */
  when?: boolean;
  /** a small arrow towards the thing the tip is about */
  pointer?: 'up' | 'down' | 'none';
  style?: StyleProp<ViewStyle>;
}) {
  const { visible, dismiss } = useTip(tip, when);
  const { isDark } = useThemeColors();
  const appear = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (!visible) return;
    Animated.spring(appear, { toValue: 1, damping: 16, stiffness: 160, mass: 0.9, useNativeDriver: true }).start();
    AccessibilityInfo.announceForAccessibility?.(t(TIPS[tip].message));
  }, [visible, appear, tip]);

  if (!visible) return null;

  const def = TIPS[tip];
  const close = () => {
    lightImpact();
    Animated.timing(appear, { toValue: 0, duration: 180, easing: Easing.in(Easing.quad), useNativeDriver: true }).start(() => dismiss());
  };

  const bg = isDark ? dkTone('#16262C') : '#FFFFFF';
  const border = isDark ? dkTone('#2C4249') : '#D8E7E7';
  const tint = isDark ? dkTone('#1F3A40') : '#E6F2F2';
  const accent = isDark ? '#FF8B5E' : '#C2410C';
  const ink = isDark ? '#FFFFFF' : '#0F2B33';
  const inkSoft = isDark ? '#C9D8DB' : '#3E5A63';

  return (
    <Animated.View
      style={[
        styles.wrap,
        {
          opacity: appear,
          transform: [
            { translateY: appear.interpolate({ inputRange: [0, 1], outputRange: [pointer === 'down' ? 10 : -10, 0] }) },
            { scale: appear.interpolate({ inputRange: [0, 1], outputRange: [0.96, 1] }) },
          ],
        },
        style,
      ]}
      accessibilityRole="alert"
    >
      {pointer === 'up' ? <View style={[styles.arrow, styles.arrowUp, { backgroundColor: bg, borderColor: border }]} /> : null}
      <View style={[styles.card, { backgroundColor: bg, borderColor: border }, isDark ? null : styles.shadow]}>
        <View style={[styles.picture, { backgroundColor: tint }]}>
          <GesturePicture kind={def.icon} color={accent} />
        </View>
        <View style={styles.words}>
          <Text style={[styles.title, { color: ink }]}>{t(def.title)}</Text>
          <Text style={[styles.message, { color: inkSoft }]}>{t(def.message)}</Text>
          <Pressable
            onPress={close}
            hitSlop={8}
            accessibilityRole="button"
            accessibilityLabel={t('Got it')}
            style={({ pressed }) => [styles.ok, { backgroundColor: accent, opacity: pressed ? 0.8 : 1 }]}
          >
            <Text style={[styles.okText, { color: isDark ? '#06282A' : '#FFFFFF' }]}>{t('Got it')}</Text>
          </Pressable>
        </View>
        <Pressable onPress={close} hitSlop={12} accessibilityRole="button" accessibilityLabel={t('Close tip')} style={styles.close}>
          <Ionicons name="close" size={18} color={inkSoft} />
        </Pressable>
      </View>
      {pointer === 'down' ? <View style={[styles.arrow, styles.arrowDown, { backgroundColor: bg, borderColor: border }]} /> : null}
    </Animated.View>
  );
}

/** A phone that slowly acts out the gesture, on a loop (still when Reduce Motion is on). */
function GesturePicture({ kind, color }: { kind: TipIcon; color: string }) {
  const move = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    let loop: Animated.CompositeAnimation | null = null;
    let alive = true;
    readReduceMotion()
      .catch(() => false)
      .then((reduce) => {
        if (!alive || reduce) return;
        loop = Animated.loop(
          Animated.sequence([
            Animated.timing(move, { toValue: 1, duration: 1100, easing: Easing.inOut(Easing.cubic), useNativeDriver: true }),
            Animated.delay(700),
            Animated.timing(move, { toValue: 0, duration: 900, easing: Easing.inOut(Easing.cubic), useNativeDriver: true }),
            Animated.delay(500),
          ])
        );
        loop.start();
      });
    return () => {
      alive = false;
      loop?.stop();
    };
  }, [move]);

  // two halves of a phone, hinged in the middle; each kind folds them differently
  const half = (side: 'a' | 'b') => {
    const sign = side === 'a' ? -1 : 1;
    let transform: any[] = [];
    if (kind === 'tent') {
      // stands up: both halves lean in to a ^ shape
      transform = [{ rotate: move.interpolate({ inputRange: [0, 1], outputRange: ['0deg', `${sign * 32}deg`] }) }];
    } else if (kind === 'book') {
      // opens like a book: the right half swings open from closed
      transform =
        side === 'b'
          ? [{ perspective: 300 }, { rotateY: move.interpolate({ inputRange: [0, 1], outputRange: ['-150deg', '0deg'] }) }]
          : [];
    } else {
      // half closes: the right half folds in part way
      transform =
        side === 'b'
          ? [{ perspective: 300 }, { rotateY: move.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '-115deg'] }) }]
          : [];
    }
    const isTent = kind === 'tent';
    return (
      <Animated.View
        style={[
          styles.half,
          { borderColor: color, transform },
          isTent
            ? { transformOrigin: side === 'a' ? 'right bottom' : 'left bottom' }
            : { transformOrigin: side === 'a' ? 'right center' : 'left center' },
        ]}
      />
    );
  };

  return (
    <View style={[styles.phone, kind === 'tent' ? styles.phoneTent : null]} importantForAccessibility="no-hide-descendants">
      {half('a')}
      <View style={[styles.hinge, { backgroundColor: color }]} />
      {half('b')}
      {kind === 'fold' ? (
        <View style={styles.badge}>
          <Ionicons name="eye-off" size={11} color={color} />
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { marginVertical: 8 },
  card: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 12,
    borderWidth: 1,
    borderRadius: Platform.OS === 'android' ? 24 : 20,
    paddingVertical: 14,
    paddingLeft: 14,
    paddingRight: 10,
  },
  shadow: {
    shadowColor: '#0F2B33',
    shadowOpacity: 0.1,
    shadowRadius: 16,
    shadowOffset: { width: 0, height: 6 },
    elevation: 3,
  },
  picture: { width: 58, height: 58, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
  phone: { flexDirection: 'row', alignItems: 'center' },
  phoneTent: { alignItems: 'flex-end', paddingTop: 10 },
  half: { width: 15, height: 26, borderWidth: 2, borderRadius: 4 },
  hinge: { width: 2, height: 18, borderRadius: 1, marginHorizontal: 1, opacity: 0.7 },
  badge: { position: 'absolute', right: -12, top: -10 },
  words: { flex: 1, minWidth: 0 },
  title: { fontSize: 15, fontWeight: '800' },
  message: { fontSize: 14, lineHeight: 19, marginTop: 3 },
  ok: { alignSelf: 'flex-start', marginTop: 10, borderRadius: 999, paddingHorizontal: 14, paddingVertical: 7 },
  okText: { fontWeight: '800', fontSize: 13 },
  close: { padding: 2 },
  arrow: { width: 14, height: 14, transform: [{ rotate: '45deg' }], borderWidth: 1, alignSelf: 'flex-end', marginRight: 28, zIndex: 1 },
  arrowUp: { marginBottom: -8, borderRightWidth: 0, borderBottomWidth: 0 },
  arrowDown: { marginTop: -8, borderLeftWidth: 0, borderTopWidth: 0 },
});
