import React from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { lightImpact } from '../../lib/haptics';
import { t } from '../../lib/i18n';
import { Ionicons } from '../../lib/SystemIcon';
import { Text } from '../../lib/TText';
import { PressableBounce } from '../Motion';
import { Image } from '../SafeImage';
import { SmoothShade } from '../SmoothShade';

/** One trip in the list of trips: its photo, name, dates and score (Oliver, 28 Dec 2026: "it's the same old ugly design"). */
export function TripCard({ width, photo, placeholder, name, line, odds, on, demo, edit, onOpen, onRename, onRemove }: {
  width: number;
  photo?: React.ComponentProps<typeof Image>['source'];
  placeholder?: React.ComponentProps<typeof Image>['source'];
  name: string;
  line: string;
  odds: number | null;
  /** the trip on the page behind */
  on: boolean;
  demo: boolean;
  /** the name being typed */
  edit?: React.ReactNode;
  onOpen: () => void;
  onRename: () => void;
  onRemove: () => void;
}) {
  const round = (icon: 'pencil' | 'trash-outline' | 'eye-off-outline', label: string, run: () => void) => (
    <Pressable onPress={() => { lightImpact(); run(); }} hitSlop={5} accessibilityRole="button" accessibilityLabel={label} style={({ pressed }) => ({ width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(20,17,15,0.55)', opacity: pressed ? 0.7 : 1 })}>
      <Ionicons name={icon} size={18} color="#FFFFFF" />
    </Pressable>
  );
  return (
    <View style={{ width }}>
      <PressableBounce scaleTo={0.98} wrapStyle={{ width }} onPress={onOpen} disabled={!!edit} accessibilityRole="button" accessibilityState={{ selected: on }} accessibilityLabel={[name, line, odds != null ? `${odds}%` : null, on ? t('Open now') : null].filter(Boolean).join(', ')} style={{ width, minHeight: 156, borderRadius: 22, overflow: 'hidden', justifyContent: 'flex-end', backgroundColor: '#3A342F' }}>
        {photo ? <Image source={photo} placeholder={placeholder} placeholderContentFit="cover" style={StyleSheet.absoluteFill} contentFit="cover" cachePolicy="memory-disk" /> : null}
        <SmoothShade stops={[[0, 0.2], [0.3, 0], [0.5, 0.15], [1, 0.95]]} />
        <View style={{ paddingHorizontal: 15, paddingBottom: 13, paddingTop: 62, flexDirection: 'row', alignItems: 'flex-end', gap: 12 }}>
          <View style={{ flex: 1, minWidth: 0 }}>
            {edit ?? (
              <>
                <Text style={{ fontSize: 24, lineHeight: 29, fontWeight: '800', letterSpacing: -0.5, color: '#FFFFFF' }} numberOfLines={2} maxFontSizeMultiplier={1.4}>{name}</Text>
                <Text style={{ fontSize: 15, lineHeight: 20, fontWeight: '600', color: '#FFFFFF' }} maxFontSizeMultiplier={1.4}>{line}</Text>
              </>
            )}
          </View>
          {odds != null && !edit ? <Text style={{ fontSize: 28, lineHeight: 33, fontWeight: '900', letterSpacing: -0.7, color: '#FFFFFF' }} maxFontSizeMultiplier={1.2}>{odds}%</Text> : null}
        </View>
        {on ? <View pointerEvents="none" style={[StyleSheet.absoluteFill, { borderRadius: 22, borderWidth: 4, borderColor: '#E8501A' }]} /> : null}
      </PressableBounce>
      {on || demo ? (
        <View pointerEvents="none" style={{ position: 'absolute', top: 13, left: 13, borderRadius: 999, paddingHorizontal: 12, paddingVertical: 5, backgroundColor: on ? '#E8501A' : 'rgba(20,17,15,0.72)' }}>
          <Text style={{ fontSize: 14, fontWeight: '800', color: '#FFFFFF' }} maxFontSizeMultiplier={1.3}>{demo ? t('Demo trip') : t('Open now')}</Text>
        </View>
      ) : null}
      {edit ? null : (
        <View style={{ position: 'absolute', top: 10, right: 10, flexDirection: 'row', gap: 8 }}>
          {round('pencil', `${t('Rename')} ${name}`, onRename)}
          {round(demo ? 'eye-off-outline' : 'trash-outline', demo ? t('Hide the demo trip') : `${t('Delete')} ${name}`, onRemove)}
        </View>
      )}
    </View>
  );
}
