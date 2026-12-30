import React from 'react';
import { Platform, StyleSheet, View } from 'react-native';
import { dkTone } from '../lib/appearance';
import { setSaving, useSaving, type Saving } from '../lib/dataSaving';
import { lightImpact } from '../lib/haptics';
import { t } from '../lib/i18n';
import { Ionicons } from '../lib/SystemIcon';
import { useThemeColors } from '../lib/theme';
import { Text } from '../lib/TText';
import { Switch } from './Switch';

/** Settings, Data saving: what each switch does, in plain words, and both off until turned on. */
export function DataSaving() {
  const { colors, isDark } = useThemeColors();
  const on: Record<Saving, boolean> = { data: useSaving('data'), storage: useSaving('storage') };
  const rows: { k: Saving; icon: React.ComponentProps<typeof Ionicons>['name']; title: string; sub: string }[] = [
    { k: 'data', icon: 'cellular', title: t('Use less data'), sub: t('Shows smaller photos and loads nothing before you need it. Good for roaming or a slow connection. Some photos look blurred.') },
    // Android keeps its saved photos under about 250 MB by itself
    ...(Platform.OS === 'ios' ? [{ k: 'storage' as const, icon: 'images' as const, title: t('Use less storage'), sub: t('Keeps saved photos under 300 MB. The ones you saw longest ago go first, and load again when you next look at them.') }] : []),
  ];
  return (
    <View style={{ gap: 12 }}>
      {rows.map((r) => (
        <View key={r.k} style={{ borderRadius: 24, padding: 18, gap: 10, backgroundColor: isDark ? dkTone('#221D19') : '#FFFFFF' }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14 }}>
            <View style={st.icon}><Ionicons name={r.icon} size={22} color="#FFFFFF" /></View>
            <Text style={{ flex: 1, minWidth: 0, fontSize: 21, lineHeight: 26, fontWeight: '800', color: colors.inkPrimary }} maxFontSizeMultiplier={1.4}>{r.title}</Text>
            <Switch value={on[r.k]} onValueChange={(v) => { lightImpact(); setSaving(r.k, v); }} trackColor={{ true: '#E8501A', false: undefined }} accessibilityLabel={r.title} accessibilityHint={r.sub} />
          </View>
          <Text style={{ fontSize: 17, lineHeight: 23, fontWeight: '500', color: colors.inkSecondary }}>{r.sub}</Text>
        </View>
      ))}
    </View>
  );
}

const st = StyleSheet.create({ icon: { width: 44, height: 44, borderRadius: 14, alignItems: 'center', justifyContent: 'center', backgroundColor: '#E8501A' } });
