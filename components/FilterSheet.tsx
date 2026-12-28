/**
 * One sheet that holds every choice of a page (Oliver, 27 Dec 2026, the calmer full pages): quiet lines with what is
 * chosen on the right, switches, and one orange button. Explore and the Map share it. A line opens to its choices as
 * buttons right under it, so nothing is more than two taps away.
 */
import React, { useState } from 'react';
import { Platform, ScrollView, StyleSheet, View } from 'react-native';
import { Switch } from './Switch';
import { selectionTick } from '../lib/haptics';
import { t } from '../lib/i18n';
import { useSafeAreaInsets } from '../lib/safeArea';
import type { Ionicons } from '../lib/SystemIcon';
import { useThemeColors } from '../lib/theme';
import { Text } from '../lib/TText';
import { useSheetTop } from '../lib/useSheetTop';
import { LineRow, TAB_ORANGE } from './FullPage';
import { PressableBounce } from './Motion';
import { Modal } from './SheetModal';

type Icon = React.ComponentProps<typeof Ionicons>['name'];
export type SheetChoice = { k: string; label: string; on: boolean; onPress: () => void; /** a picture in place of the words (an award's own logo), with what it can't say itself; `label` is still what is read out */ face?: React.ReactNode };
/** iOS drops a sheet or a page opened while another sheet is still closing: this long after it */
export const SHEET_GONE_MS = Platform.OS === 'ios' ? 450 : 260;

/** A line whose choices open under it. `chosen` colours the value, so what is on stands out from "Any". */
export function ChoiceRow({ icon, title, sub, value, chosen, open, onToggle, choices, many, children }: { icon: Icon; title: string; sub?: string; value: string; chosen?: boolean; open: boolean; onToggle: () => void; choices: SheetChoice[]; /** more than one can be on */ many?: boolean; children?: React.ReactNode }) {
  const { colors, isDark } = useThemeColors();
  return (
    <View>
      <LineRow icon={icon} title={title} sub={sub} value={value} selected={chosen} chevron={open ? 'up' : 'down'} onPress={() => { selectionTick(); onToggle(); }} />
      {open ? (
        <View style={{ paddingHorizontal: 14, paddingBottom: 14, gap: 12 }}>
          <View style={st.choices}>
            {choices.map((c) => (
              <PressableBounce
                key={c.k}
                scaleTo={0.95}
                wrapStyle={{ maxWidth: '100%' }}
                onPress={() => { selectionTick(); c.onPress(); }}
                accessibilityRole={many ? 'checkbox' : 'radio'}
                accessibilityLabel={c.label}
                accessibilityState={many ? { checked: c.on } : { selected: c.on }}
                style={[st.choice, c.on ? { backgroundColor: TAB_ORANGE, borderColor: TAB_ORANGE } : { backgroundColor: isDark ? '#2B2521' : colors.sand, borderColor: isDark ? '#4A4038' : '#E0CDB8' }]}
              >
                {c.face ?? <Text style={{ fontSize: 15, lineHeight: 20, fontWeight: c.on ? '800' : '600', color: c.on ? '#FFFFFF' : colors.inkPrimary }} maxFontSizeMultiplier={1.5}>{c.label}</Text>}
              </PressableBounce>
            ))}
          </View>
          {children}
        </View>
      ) : null}
    </View>
  );
}

/** A line with a switch. */
export function SwitchRow({ icon, title, sub, on, onChange }: { icon: Icon; title: string; sub?: string; on: boolean; onChange: (on: boolean) => void }) {
  const { isDark } = useThemeColors();
  return (
    <LineRow
      icon={icon}
      title={title}
      sub={sub}
      end={<Switch value={on} onValueChange={(v) => { selectionTick(); onChange(v); }} trackColor={{ true: '#2E9E4F', false: isDark ? '#4A4038' : '#DCD0C0' }} thumbColor={Platform.OS === 'android' ? '#FFFFFF' : undefined} accessibilityLabel={title} />}
    />
  );
}

export function FilterSheet({ visible, title, onClose, onClear, done, first, second, children }: {
  visible: boolean;
  title: string;
  onClose: () => void;
  /** nothing chosen: no Clear */
  onClear?: () => void;
  done: string;
  /** given the width they have */
  first: (w: number) => React.ReactNode;
  /** beside the first part where there is room, under it on a phone */
  second?: (w: number) => React.ReactNode;
  /** sheets of its own (the calendar) */
  children?: React.ReactNode;
}) {
  const { colors, isDark } = useThemeColors();
  const insets = useSafeAreaInsets();
  const sheetTop = useSheetTop();
  const [w, setW] = useState(0);
  // the clock's column on the Duo, the notch of a phone on its side
  const left = 16 + (insets.left > 40 ? insets.left : 0);
  const right = 16 + (insets.right > 40 ? insets.right : 0);
  const room = Math.max(0, w - left - right);
  const two = Boolean(second) && room >= 620;
  const part = two ? Math.floor((room - 16) / 2) : room;
  return (
    <Modal visible={visible} animationType="slide" presentationStyle="pageSheet" onRequestClose={onClose}>
      <View style={{ flex: 1, backgroundColor: colors.sand, paddingTop: Platform.OS === 'android' ? sheetTop + 10 : 20 }} onLayout={(e) => setW(Math.round(e.nativeEvent.layout.width))}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingLeft: left, paddingRight: right, paddingBottom: 12 }}>
          <Text accessibilityRole="header" style={{ flex: 1, fontSize: 28, lineHeight: 34, fontWeight: '800', letterSpacing: -0.6, color: colors.inkPrimary }} maxFontSizeMultiplier={1.3}>{title}</Text>
          {onClear ? (
            <PressableBounce scaleTo={0.94} onPress={() => { selectionTick(); onClear(); }} hitSlop={8} accessibilityRole="button" style={{ minHeight: 44, justifyContent: 'center', paddingHorizontal: 4 }}>
              <Text style={{ fontSize: 17, fontWeight: '700', color: isDark ? '#FF8B5E' : '#C2410C' }} maxFontSizeMultiplier={1.3}>{t('Clear')}</Text>
            </PressableBounce>
          ) : null}
        </View>
        <ScrollView style={{ flex: 1 }} showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingLeft: left, paddingRight: right, paddingBottom: 18 }}>
          {room > 0 ? (
            <View style={{ flexDirection: two ? 'row' : 'column', alignItems: two ? 'flex-start' : 'stretch', gap: 16 }}>
              <View style={[{ gap: 16 }, two ? { width: part } : null]}>{first(part)}</View>
              {second ? <View style={[{ gap: 16 }, two ? { width: part } : null]}>{second(part)}</View> : null}
            </View>
          ) : null}
        </ScrollView>
        <View style={{ paddingLeft: left, paddingRight: right, paddingTop: 10, paddingBottom: Math.max(Platform.OS === 'ios' ? Math.min(insets.bottom, 34) /* not the tab bar behind the sheet */ : insets.bottom, 14) + 4 }}>
          <PressableBounce scaleTo={0.97} onPress={() => { selectionTick(); onClose(); }} accessibilityRole="button" style={st.done}>
            <Text style={{ fontSize: 18, fontWeight: '800', color: '#FFFFFF', textAlign: 'center' }} maxFontSizeMultiplier={1.4}>{done}</Text>
          </PressableBounce>
        </View>
        {children}
      </View>
    </Modal>
  );
}

const st = StyleSheet.create({
  choices: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  choice: { minHeight: 44, justifyContent: 'center', paddingHorizontal: 15, paddingVertical: 8, borderRadius: 22, borderWidth: 1.5 },
  done: { minHeight: 54, borderRadius: 27, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 20, paddingVertical: 10, backgroundColor: TAB_ORANGE },
});
