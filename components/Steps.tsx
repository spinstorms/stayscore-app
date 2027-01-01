import React from 'react';
import { ActivityIndicator, Image, Pressable, ScrollView, View, type ImageSourcePropType } from 'react-native';
import { lightImpact } from '../lib/haptics';
import { t } from '../lib/i18n';
import { Ionicons } from '../lib/SystemIcon';
import { useThemeColors } from '../lib/theme';
import { Text } from '../lib/TText';
import { PressableBounce, Rise } from './Motion';

/**
 * One question at a time, the same in every menu and form (Oliver, 1 Jan 2027: "1 step at a time on the menus, please ... this
 * should be the same with all menus on this app"). A window is: StepHead (the question, a way back, a way out), its answers
 * (BigAnswer: a tap moves on), at most one StepButton where something is typed, and one QuietLink for everything else.
 */
export function useStepColors() {
  const { isDark } = useThemeColors();
  return isDark
    ? { dark: true, card: '#26211D', tile: '#3A332D', line: '#4A423A', ink: '#F5F2EC', sub: '#C4B9AD', tap: '#FF8B5E', bad: '#FF9A8A', round: '#3A332D' }
    : { dark: false, card: '#FFFFFF', tile: '#F7F0E3', line: '#E9DFCF', ink: '#0F2B33', sub: '#4A443C', tap: '#C2410C', bad: '#B3261E', round: '#F7F0E3' };
}

export function StepHead({ title, sub, icon, onBack, onClose }: { title: string; sub?: string | null; /** on the first step, where the way back is on the others */ icon?: React.ComponentProps<typeof Ionicons>['name']; onBack?: (() => void) | null; onClose: () => void }) {
  const c = useStepColors();
  const round = { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center' } as const;
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 11 }}>
      {onBack ? (
        <Pressable onPress={() => { lightImpact(); onBack(); }} accessibilityRole="button" accessibilityLabel={t('Back')} hitSlop={10} style={[round, { backgroundColor: c.round }]}>
          <Ionicons name="chevron-back" size={20} color={c.ink} />
        </Pressable>
      ) : icon ? <View style={[round, { backgroundColor: '#E8501A' }]}><Ionicons name={icon} size={19} color="#FFFFFF" /></View> : null}
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text style={{ color: c.ink, fontSize: 19, lineHeight: 24, fontWeight: '800' }} accessibilityRole="header" maxFontSizeMultiplier={1.3}>{title}</Text>
        {sub ? <Text style={{ color: c.sub, fontSize: 14.5, lineHeight: 19, fontWeight: '600' }} numberOfLines={1} maxFontSizeMultiplier={1.3}>{sub}</Text> : null}
      </View>
      <Pressable onPress={onClose} accessibilityRole="button" accessibilityLabel={t('Close')} hitSlop={10} style={[round, { backgroundColor: c.round }]}>
        <Ionicons name="close" size={20} color={c.ink} />
      </Pressable>
    </View>
  );
}

/** the part between the question and the button. `step` names the step, so each one rises in */
export function StepBody({ step, children, scrollRef }: { step: string; children: React.ReactNode; scrollRef?: React.Ref<React.ComponentRef<typeof ScrollView>> }) {
  return (
    <ScrollView ref={scrollRef} keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag" style={{ flexGrow: 0, flexShrink: 1 }} contentContainerStyle={{ paddingBottom: 4, paddingRight: 1 }}>
      <Rise key={step} style={{ gap: 8, marginTop: 14 }}>{children}</Rise>
    </ScrollView>
  );
}

/** one answer: a tap picks it and moves on. `value` is what is chosen now, where the step is a list of things to change */
export function BigAnswer({ label, sub, icon, photo, value, onPress, busy, disabled, bad }: { label: string; sub?: string | null; icon?: React.ComponentProps<typeof Ionicons>['name']; photo?: ImageSourcePropType | null; value?: string | null; onPress: () => void; busy?: boolean; disabled?: boolean; /** it removes something */ bad?: boolean }) {
  const c = useStepColors();
  return (
    <PressableBounce scaleTo={0.97} disabled={disabled || busy} onPress={() => { lightImpact(); onPress(); }} accessibilityRole="button" accessibilityLabel={[label, value, sub].filter(Boolean).join('. ')} style={{ minHeight: photo ? 76 : 60, borderRadius: 18, borderWidth: 1, borderColor: c.line, backgroundColor: c.tile, flexDirection: 'row', alignItems: 'center', gap: 12, paddingLeft: photo ? 10 : 16, paddingRight: 14, paddingVertical: photo ? 10 : 8, opacity: disabled ? 0.45 : 1 }}>
      {photo ? <Image source={photo} fadeDuration={0} style={{ width: 78, height: 56, borderRadius: 13 }} resizeMode="cover" /> : icon ? <Ionicons name={icon} size={22} color={bad ? c.bad : c.tap} /> : null}
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text style={{ color: bad ? c.bad : c.ink, fontSize: 18, lineHeight: 23, fontWeight: '800' }} numberOfLines={2} maxFontSizeMultiplier={1.3}>{label}</Text>
        {sub ? <Text style={{ color: c.sub, fontSize: 15, lineHeight: 20, fontWeight: '600' }} numberOfLines={2} maxFontSizeMultiplier={1.3}>{sub}</Text> : null}
      </View>
      {value ? <Text style={{ color: c.tap, fontSize: 16, lineHeight: 21, fontWeight: '800', maxWidth: '45%' }} numberOfLines={1} maxFontSizeMultiplier={1.2}>{value}</Text> : null}
      {busy ? <ActivityIndicator color={c.tap} /> : bad ? null : <Ionicons name="chevron-forward" size={18} color={c.sub} />}
    </PressableBounce>
  );
}

/** the one thing to press on a step where something is typed or counted */
export function StepButton({ label, onPress, busy, off }: { label: string; onPress: () => void; busy?: boolean; off?: boolean }) {
  return (
    <PressableBounce scaleTo={0.98} onPress={() => { lightImpact(); onPress(); }} disabled={off || busy} accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ disabled: !!(off || busy) }} style={{ minHeight: 54, marginTop: 14, borderRadius: 18, backgroundColor: '#E8501A', alignItems: 'center', justifyContent: 'center', paddingHorizontal: 16, opacity: off ? 0.4 : busy ? 0.75 : 1 }}>
      {busy ? <ActivityIndicator color="#FFFFFF" /> : <Text style={{ color: '#FFFFFF', fontSize: 18, lineHeight: 23, fontWeight: '900', textAlign: 'center' }} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.75} maxFontSizeMultiplier={1.3}>{label}</Text>}
    </PressableBounce>
  );
}

/** everything else, in one line under the answers */
export function QuietLink({ label, onPress, bad }: { label: string; onPress: () => void; bad?: boolean }) {
  const c = useStepColors();
  return (
    <Pressable onPress={() => { lightImpact(); onPress(); }} accessibilityRole="button" hitSlop={8} style={({ pressed }) => ({ marginTop: 16, alignSelf: 'center', opacity: pressed ? 0.6 : 1 })}>
      <Text style={{ color: bad ? c.bad : c.tap, fontSize: 15.5, lineHeight: 20, fontWeight: '800', textAlign: 'center' }} maxFontSizeMultiplier={1.3}>{label}</Text>
    </Pressable>
  );
}
