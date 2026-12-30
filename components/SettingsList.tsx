import { MaterialIcons } from '@expo/vector-icons';
import { Ionicons } from '../lib/SystemIcon';
import React from 'react';
import { Platform, Pressable, StyleSheet, View } from 'react-native';
import { Text } from '../lib/TText';
import { useThemeColors } from '../lib/theme';

/**
 * Settings lists that look like the phone's own Settings (Oliver 15 Dec 2026, from Tripsy: "it keeps the Apple design
 * and we've totally destroyed the Apple design"). iPhone: sand background, white rounded groups, orange line
 * icons, hairlines that start under the text, grey values and chevrons. Android: Material 3 Expressive, as in Android
 * 16's Settings: each row its own tile with a 2 dp gap, big corners at the ends of a group, small ones in between,
 * section titles in the accent colour.
 */
const IOS = Platform.OS === 'ios';
export const ORANGE = '#E8501A';

export type SettingsPalette = {
  bg: string;
  cell: string;
  sep: string;
  label: string;
  secondary: string;
  tertiary: string;
  header: string;
  icon: string;
  pressed: string;
};

export function useSettingsPalette(): SettingsPalette {
  const { isDark, colors } = useThemeColors();
  // the same warm page colour as every other page (27 Dec 2026, the calmer look)
  const bg = colors.sand;
  if (IOS) {
    return isDark
      ? { bg, cell: '#1F1B18', sep: '#3A322B', label: '#FFFFFF', secondary: '#98989F', tertiary: '#5A5A5F', header: '#8D8D93', icon: '#FF7A45', pressed: '#2C2C2E' }
      : { bg, cell: '#FFFFFF', sep: '#E8DCCB', label: '#000000', secondary: '#6E655B', tertiary: '#A79C8D', header: '#6D6D72', icon: ORANGE, pressed: '#E5E5EA' };
  }
  // Material 3 roles from the StayOdds orange seed (surfaceContainer behind, surfaceBright tiles)
  return isDark
    ? { bg, cell: '#2B211E', sep: 'transparent', label: '#F1DFDA', secondary: '#D8C2BB', tertiary: '#A08D87', header: '#FFB59B', icon: '#D8C2BB', pressed: '#3A2E2A' }
    : { bg, cell: '#F3ECE3', sep: 'transparent', label: '#231917', secondary: '#53433E', tertiary: '#85736D', header: '#A33A0F', icon: '#53433E', pressed: '#E8DFD4' };
}

type ItemProps = {
  /** iPhone line icon (Ionicons) */
  ion?: keyof typeof Ionicons.glyphMap;
  /** Android icon (Material Symbols) */
  md?: keyof typeof MaterialIcons.glyphMap;
  /** a picture in the icon's place (an AI's logo) */
  leading?: React.ReactNode;
  title: string;
  sub?: string;
  value?: string;
  onPress?: () => void;
  right?: React.ReactNode;
  chevron?: 'right' | 'open' | 'expand' | 'collapse';
  /** a choice in an open picker: a tick when it is the one picked */
  checked?: boolean;
  /** a choice in an open picker: lines up with the titles above it */
  option?: boolean;
  tint?: string;
  first?: boolean;
  last?: boolean;
};

export function SettingsItem(p: ItemProps) {
  const c = useSettingsPalette();
  const hasIcon = !!(p.leading || p.ion || p.md);
  const iconBox = (
    <View style={s.iconBox}>
      {p.leading ??
        (IOS ? (
          p.ion ? <Ionicons name={p.ion} size={23} color={p.tint ?? c.icon} /> : null
        ) : p.md ? (
          <MaterialIcons name={p.md} size={24} color={p.tint ?? c.icon} />
        ) : null)}
    </View>
  );
  const radius = IOS ? {} : { borderTopLeftRadius: p.first ? 22 : 5, borderTopRightRadius: p.first ? 22 : 5, borderBottomLeftRadius: p.last ? 22 : 5, borderBottomRightRadius: p.last ? 22 : 5 };
  const chevron = p.chevron
    ? IOS
      ? (
          <Ionicons
            name={p.chevron === 'open' ? 'open-outline' : p.chevron === 'expand' ? 'chevron-expand' : p.chevron === 'collapse' ? 'chevron-up' : 'chevron-forward'}
            size={p.chevron === 'right' ? 17 : 16}
            color={p.chevron === 'open' ? c.icon : c.tertiary}
          />
        )
      : (
          <MaterialIcons name={p.chevron === 'open' ? 'open-in-new' : p.chevron === 'expand' ? 'expand-more' : p.chevron === 'collapse' ? 'expand-less' : 'chevron-right'} size={22} color={c.secondary} />
        )
    : null;
  return (
    <Pressable
      onPress={p.onPress}
      disabled={!p.onPress}
      // a row that only holds a switch lets a screen reader reach the switch itself
      accessible={Boolean(p.onPress)}
      accessibilityRole={p.onPress ? 'button' : undefined}
      accessibilityState={p.option ? { selected: !!p.checked } : undefined}
      accessibilityLabel={p.value ? `${p.title}, ${p.value}` : p.title}
      android_ripple={IOS ? undefined : { color: c.pressed }}
      style={({ pressed }) => [
        IOS ? s.rowIos : s.rowMd,
        { backgroundColor: IOS && pressed ? c.pressed : c.cell },
        radius,
        p.option && (IOS ? { paddingLeft: 54 } : { paddingLeft: 56 }),
      ]}
    >
      {hasIcon && !p.option ? iconBox : null}
      <View style={[s.body, IOS && !p.first && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: c.sep }]}>
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text style={[IOS ? s.titleIos : s.titleMd, { color: c.label }, p.option && p.checked && !IOS && { fontWeight: '700' }]} numberOfLines={2}>
            {p.title}
          </Text>
          {p.sub ? <Text style={[IOS ? s.subIos : s.subMd, { color: c.secondary }]}>{p.sub}</Text> : null}
          {/* Material: the value is the line under the title */}
          {!IOS && p.value ? <Text style={[s.subMd, { color: c.secondary }]} numberOfLines={1}>{p.value}</Text> : null}
        </View>
        {IOS && p.value ? <Text style={[s.valueIos, { color: c.secondary }]} numberOfLines={1}>{p.value}</Text> : null}
        {p.right}
        {p.option && p.checked ? (IOS ? <Ionicons name="checkmark" size={20} color={c.icon} /> : <MaterialIcons name="check" size={22} color={c.header} />) : null}
        {chevron}
      </View>
    </Pressable>
  );
}

/** A titled group of rows (iPhone: one rounded white box; Android: tiles with 2 dp gaps). */
export function SettingsGroup({ title, footer, children }: { title?: string; footer?: string; children: React.ReactNode }) {
  const c = useSettingsPalette();
  // rows wrapped together (<>…</>) count one by one, so the first and last of the box get its corners
  const flat = (n: React.ReactNode): React.ReactNode[] => React.Children.toArray(n).flatMap((x) => (React.isValidElement<{ children?: React.ReactNode }>(x) && x.type === React.Fragment ? flat(x.props.children).map((y, i) => (React.isValidElement(y) ? React.cloneElement(y, { key: `${x.key}${y.key ?? i}` }) : y)) : [x]));
  const rows = flat(children) as React.ReactElement<ItemProps>[];
  return (
    <View>
      {title ? <Text style={[IOS ? s.headerIos : s.headerMd, { color: c.header }]}>{IOS ? title.toUpperCase() : title}</Text> : null}
      <View style={IOS ? [s.groupIos, { backgroundColor: c.cell }] : s.groupMd}>
        {rows.map((r, i) => (React.isValidElement(r) ? React.cloneElement(r, { first: i === 0, last: i === rows.length - 1 }) : r))}
      </View>
      {footer ? <Text style={[s.footer, { color: c.secondary }]}>{footer}</Text> : null}
    </View>
  );
}

const s = StyleSheet.create({
  rowIos: { flexDirection: 'row', alignItems: 'stretch', paddingLeft: 16, minHeight: 52 },
  rowMd: { flexDirection: 'row', alignItems: 'center', paddingLeft: 16, minHeight: 64 },
  iconBox: { width: 26, marginRight: 14, alignItems: 'center', justifyContent: 'center', alignSelf: 'center' },
  body: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 8, paddingRight: 16, paddingVertical: 11, minHeight: 52 },
  titleIos: { fontSize: 17, lineHeight: 22, letterSpacing: -0.4 },
  titleMd: { fontSize: 16, lineHeight: 22, letterSpacing: 0.15 },
  subIos: { fontSize: 13, lineHeight: 17, marginTop: 1 },
  subMd: { fontSize: 14, lineHeight: 19, letterSpacing: 0.25, marginTop: 1 },
  valueIos: { fontSize: 17, letterSpacing: -0.4, maxWidth: 190 },
  headerIos: { fontSize: 13, letterSpacing: -0.08, marginLeft: 20, marginBottom: 7 },
  headerMd: { fontSize: 14, fontWeight: '600', letterSpacing: 0.1, marginLeft: 16, marginBottom: 8 },
  groupIos: { borderRadius: 26, overflow: 'hidden' },
  groupMd: { gap: 2 },
  footer: { fontSize: 13, lineHeight: 18, marginHorizontal: 20, marginTop: 7 },
});
