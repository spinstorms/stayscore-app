import { useFocusEffect } from 'expo-router';
import React, { useCallback, useEffect, useState } from 'react';
import { BackHandler, Keyboard, KeyboardAvoidingView, Platform, Pressable, View } from 'react-native';
import { lightImpact } from '../../lib/haptics';
import { t } from '../../lib/i18n';
import { Ionicons } from '../../lib/SystemIcon';
import { Text } from '../../lib/TText';
import { Rise } from '../Motion';
import { useStepColors } from '../Steps';

/**
 * One question at a time inside a page or a card, where there is no window to close (components/Steps.tsx is for windows).
 * Android's back goes a question back, only while this page is the one on screen.
 */
export function InlineSteps({ title, step, onBack, children }: { title: string; /** names the step, so each one rises in */ step: string; onBack?: (() => void) | null; children: React.ReactNode }) {
  const c = useStepColors();
  useFocusEffect(
    useCallback(() => {
      if (!onBack || Platform.OS !== 'android') return undefined;
      const sub = BackHandler.addEventListener('hardwareBackPress', () => { onBack(); return true; });
      return () => sub.remove();
    }, [onBack])
  );
  return (
    <View style={{ gap: 12 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 11, minHeight: 36 }}>
        {onBack ? (
          <Pressable onPress={() => { lightImpact(); onBack(); }} accessibilityRole="button" accessibilityLabel={t('Back')} hitSlop={10} style={{ width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center', backgroundColor: c.round }}>
            <Ionicons name="chevron-back" size={20} color={c.ink} />
          </Pressable>
        ) : null}
        <Text style={{ flex: 1, color: c.ink, fontSize: 19, lineHeight: 24, fontWeight: '800' }} accessibilityRole="header" maxFontSizeMultiplier={1.3}>{title}</Text>
      </View>
      <Rise key={step} style={{ gap: 8 }}>{children}</Rise>
    </View>
  );
}

/** Keeps what is in a window above the keyboard. Some Android phones make the window shorter for it, some lay it on top. */
export function KeysRoom({ children }: { children: React.ReactNode }) {
  const [keys, setKeys] = useState(0);
  const [room, setRoom] = useState({ w: 0, full: 0, now: 0 });
  useEffect(() => {
    if (Platform.OS !== 'android') return undefined;
    const up = Keyboard.addListener('keyboardDidShow', (e) => setKeys(e.endCoordinates.height));
    const down = Keyboard.addListener('keyboardDidHide', () => setKeys(0));
    return () => { up.remove(); down.remove(); };
  }, []);
  const under = Math.max(0, keys - (room.full - room.now));
  return (
    <KeyboardAvoidingView
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      onLayout={(e) => {
        if (Platform.OS !== 'android') return;
        const { width: w, height: h } = e.nativeEvent.layout;
        setRoom((r) => ({ w, full: w === r.w ? Math.max(r.full, h) : h, now: h }));
      }}
      style={[{ flex: 1 }, under ? { paddingBottom: under } : null]}
    >
      {children}
    </KeyboardAvoidingView>
  );
}
