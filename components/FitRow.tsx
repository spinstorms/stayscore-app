import { usePathname } from 'expo-router';
import React, { useRef, useState } from 'react';
import { Modal, Platform, Pressable, ScrollView, StyleSheet, useWindowDimensions, View, type StyleProp, type ViewStyle } from 'react-native';

import { lightImpact } from '../lib/haptics';
import { t } from '../lib/i18n';
import { Ionicons } from '../lib/SystemIcon';
import { useFootInPopUp } from '../lib/navButtons';
import { useThemeColors } from '../lib/theme';
import { Text } from '../lib/TText';

export type FitItem<K extends string> = { k: K; /** its words, for the list behind More */ name: string; el: React.ReactNode };

/**
 * One row of buttons that is never cut off at the edge (Oliver, 28 Dec 2026: "I know they scroll, but they're still cut off, and
 * I don't think that looks good"): as many as fit whole, then one at the end that opens the rest. When the chosen one is among
 * the rest, that last button carries its name.
 */
export function FitRow<K extends string>({ items, value, onPick, more, gap = 8, fill, inOrder, style }: {
  items: readonly FitItem<K>[];
  value: K | null;
  onPick: (k: K) => void;
  /** draws the last button: "More", or the chosen one's name */
  more: (label: string, on: boolean, open: () => void) => React.ReactNode;
  gap?: number;
  /** the buttons grow to fill the row even when they all fit */
  fill?: boolean;
  /** months: stop at the first that doesn't fit, so April is never followed by July */
  inOrder?: boolean;
  style?: StyleProp<ViewStyle>;
}) {
  const { isDark } = useThemeColors();
  const win = useWindowDimensions();
  const [room, setRoom] = useState(0);
  const [w, setW] = useState<Record<string, number>>({});
  // the list belongs to the page it was opened on: a widget or a notification tapped meanwhile used to open its page under it
  const path = usePathname();
  const [box, setAt] = useState<{ x: number; y: number; w: number; h: number; path: string } | null>(null);
  const at = box?.path === path ? box : null;
  if (box && !at) setAt(null); // and it stays shut when you come back
  useFootInPopUp(Boolean(at));
  const end = useRef<React.ComponentRef<typeof View>>(null);
  const note = (k: string, v: number) => setW((o) => (Math.abs((o[k] ?? 0) - v) < 1 ? o : { ...o, [k]: Math.ceil(v) }));
  const known = room > 0 && items.every((i) => w[`i:${i.k}`]) && !!w.more;
  const all = items.reduce((n, i) => n + (w[`i:${i.k}`] ?? 0), 0) + gap * Math.max(0, items.length - 1);
  let shown = items;
  let rest: readonly FitItem<K>[] = [];
  if (known && all > room + 0.5) {
    // in their own order, leaving out any that is too long for what is left, so a long name never leaves the row half empty
    const fits = (last: number) => {
      let used = last;
      let full = false;
      return items.filter((i) => {
        const next = used + gap + (w[`i:${i.k}`] ?? 0);
        if (full || next > room) {
          full = full || !!inOrder;
          return false;
        }
        used = next;
        return true;
      });
    };
    shown = fits(w.more);
    // the last button carries the chosen one's name when it is not in the row, so that is the room it needs
    if (value != null && !shown.some((i) => i.k === value) && w.named) shown = fits(w.named).filter((i) => i.k !== value);
    rest = items.filter((i) => !shown.includes(i));
  }
  const chosen = rest.find((i) => i.k === value);
  const open = () => {
    lightImpact();
    end.current?.measureInWindow((x, y, ww, h) => setAt({ x, y, w: ww, h, path }));
  };
  const picked = items.find((i) => i.k === value);
  const ink = isDark ? '#F5F2EC' : '#0F2B33';
  const listW = Math.min(300, win.width - 24);
  const listH = Math.min(items.length * 50 + 12, win.height * 0.6);
  const below = at ? at.y + at.h + 8 + listH < win.height - 16 : true;
  return (
    <View style={[{ flexGrow: 0 }, style]} onLayout={(e) => setRoom(Math.floor(e.nativeEvent.layout.width))}>
      {/* every button at its own width, unseen: what fits is worked out from these */}
      <View pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={{ position: 'absolute', height: 0, width: 0, overflow: 'hidden', opacity: 0 }}>
        <View style={{ position: 'absolute', flexDirection: 'row', width: 9000 }}>
          {items.map((i) => <View key={i.k} onLayout={(e) => note(`i:${i.k}`, e.nativeEvent.layout.width)}>{i.el}</View>)}
          <View onLayout={(e) => note('more', e.nativeEvent.layout.width)}>{more(t('More'), false, open)}</View>
          {picked ? <View onLayout={(e) => note('named', e.nativeEvent.layout.width)}>{more(picked.name, true, open)}</View> : null}
        </View>
      </View>
      <View style={{ flexDirection: 'row', gap, opacity: known ? 1 : 0, overflow: known ? 'visible' : 'hidden' }}>
        {shown.map((i) => <View key={i.k} style={rest.length || fill ? { flexGrow: 1 } : undefined}>{i.el}</View>)}
        {rest.length ? <View ref={end} collapsable={false} style={{ flexGrow: 1, flexShrink: 1, maxWidth: room || undefined }}>{more(chosen ? chosen.name : t('More'), !!chosen, open)}</View> : null}
      </View>
      <Modal visible={!!at} transparent animationType="fade" statusBarTranslucent={Platform.OS === 'android'} onRequestClose={() => setAt(null)} supportedOrientations={['portrait', 'portrait-upside-down', 'landscape']}>
        <Pressable style={[StyleSheet.absoluteFill, { backgroundColor: 'rgba(0,0,0,0.25)' }]} onPress={() => setAt(null)} accessibilityLabel={t('Close')} />
        {at ? (
          <View style={[st.list, { backgroundColor: isDark ? '#26211D' : '#FFFFFF', width: listW, maxHeight: win.height * 0.6, left: Math.max(12, Math.min(win.width - listW - 12, at.x + at.w - listW)) }, below ? { top: at.y + at.h + 8 } : { top: Math.max(12, at.y - listH - 8) }]}>
            <ScrollView bounces={false} contentContainerStyle={{ paddingVertical: 6 }}>
              {rest.map((i) => {
                const on = i.k === value;
                return (
                  <Pressable key={i.k} onPress={() => { setAt(null); if (!on) onPick(i.k); }} accessibilityRole="tab" accessibilityState={{ selected: on }} style={({ pressed }) => [st.line, pressed && { opacity: 0.6 }]}>
                    <Text style={{ flex: 1, fontSize: 17, fontWeight: on ? '800' : '700', color: on ? (isDark ? '#FF8B5E' : '#C2410C') : ink }} numberOfLines={1}>{i.name}</Text>
                    {on ? <Ionicons name="checkmark" size={20} color={isDark ? '#FF8B5E' : '#C2410C'} /> : null}
                  </Pressable>
                );
              })}
            </ScrollView>
          </View>
        ) : null}
      </Modal>
    </View>
  );
}

const st = StyleSheet.create({
  list: { position: 'absolute', borderRadius: 20, shadowColor: '#000', shadowOpacity: 0.25, shadowRadius: 18, shadowOffset: { width: 0, height: 8 }, elevation: 12 },
  chip: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, minHeight: 42, paddingHorizontal: 14, borderRadius: 21, borderWidth: 1.5 },
  line: { minHeight: 50, flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 18 },
});

/** A row of ordinary choices (months, places, lists), whole on every phone: the rest are behind More. */
export function ChipRow<K extends string>({ items, value, onPick, on = '#E8501A', inOrder, style }: { items: readonly { k: K; name: string; /** the full name, for reading aloud and the list */ long?: string; icon?: React.ComponentProps<typeof Ionicons>['name'] }[]; value: K | null; onPick: (k: K) => void; /** the chosen one's colour */ on?: string; style?: StyleProp<ViewStyle>; inOrder?: boolean }) {
  const { isDark } = useThemeColors();
  const ink = isDark ? '#F5F2EC' : '#0F2B33';
  const look = (sel: boolean) => [st.chip, sel ? { backgroundColor: on, borderColor: on } : { backgroundColor: isDark ? '#26211D' : '#FFFFFF', borderColor: isDark ? '#4A4038' : '#E0CDB8' }];
  const words = (sel: boolean) => ({ fontSize: 15, fontWeight: '700' as const, color: sel ? '#FFFFFF' : ink });
  const pick = (k: K) => { lightImpact(); onPick(k); };
  return (
    <FitRow
      gap={7}
      inOrder={inOrder}
      style={style}
      value={value}
      onPick={pick}
      items={items.map((x) => {
        const sel = x.k === value;
        return {
          k: x.k,
          name: x.long ?? x.name,
          el: (
            <Pressable onPress={() => pick(x.k)} accessibilityRole="button" accessibilityLabel={x.long ?? x.name} accessibilityState={{ selected: sel }} style={({ pressed }) => [look(sel), pressed && { opacity: 0.75 }]}>
              {x.icon ? <Ionicons name={x.icon} size={16} color={sel ? '#FFFFFF' : ink} /> : null}
              <Text style={words(sel)} numberOfLines={1} maxFontSizeMultiplier={1.35}>{x.name}</Text>
            </Pressable>
          ),
        };
      })}
      more={(label, sel, open) => (
        <Pressable onPress={open} accessibilityRole="button" style={({ pressed }) => [look(sel), pressed && { opacity: 0.75 }]}>
          <Text style={[words(sel), { flexShrink: 1 }]} numberOfLines={1} maxFontSizeMultiplier={1.35}>{label}</Text>
          <Ionicons name="chevron-down" size={14} color={words(sel).color} />
        </Pressable>
      )}
    />
  );
}
