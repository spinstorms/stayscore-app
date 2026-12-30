import { StatusBar } from 'expo-status-bar';
import React, { useState } from 'react';
import { Modal, Platform, Pressable, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { SafeAreaProvider, useSafeAreaInsets } from 'react-native-safe-area-context';

import { lightImpact } from '../../lib/haptics';
import { t } from '../../lib/i18n';
import { useDarkFootInPopUp } from '../../lib/navButtons';
import { Ionicons } from '../../lib/SystemIcon';
import { Text } from '../../lib/TText';

/** The round white button that opens a map across the whole screen, and brings it back (Oliver, 28 Dec 2026: "every map
 *  should be openable in full screen if you want to do it"). A tap on the empty map does the same. */
export function MapSizeButton({ full, onPress, style }: { full?: boolean; onPress: () => void; style?: StyleProp<ViewStyle> }) {
  return (
    <Pressable
      onPress={() => { lightImpact(); onPress(); }}
      hitSlop={6}
      accessibilityRole="button"
      accessibilityLabel={full ? t('Make the map small again') : t('Open the map full screen')}
      style={[s.round, style]}
    >
      <Ionicons name={full ? 'contract' : 'expand'} size={22} color="#1B1A17" />
    </Pressable>
  );
}

/** A map on its own, over everything. Only the map drawn here is alive: the page puts its own away while this is open, as
 *  two maps at once cost a phone a lot of memory. */
export function FullMap({ open, onClose, title, children }: { open: boolean; onClose: () => void; title?: string; children: (w: number, h: number) => React.ReactNode }) {
  return (
    <Modal visible={open} animationType="fade" presentationStyle="fullScreen" statusBarTranslucent={Platform.OS === 'android'} navigationBarTranslucent={Platform.OS === 'android'} onRequestClose={onClose} supportedOrientations={['portrait', 'portrait-upside-down', 'landscape']}>
      <SafeAreaProvider>{open ? <Inside onClose={onClose} title={title}>{children}</Inside> : null}</SafeAreaProvider>
    </Modal>
  );
}

function Inside({ onClose, title, children }: { onClose: () => void; title?: string; children: (w: number, h: number) => React.ReactNode }) {
  const insets = useSafeAreaInsets();
  const [box, setBox] = useState({ w: 0, h: 0 });
  useDarkFootInPopUp(true, box.w);
  return (
    <View
      style={{ flex: 1, backgroundColor: '#000' }}
      onLayout={(e) => { const w = Math.round(e.nativeEvent.layout.width), h = Math.round(e.nativeEvent.layout.height); setBox((b) => (b.w === w && b.h === h ? b : { w, h })); }}
    >
      <StatusBar style="light" />
      {box.w && box.h ? children(box.w, box.h) : null}
      {/* top left: the iPhone Duo keeps its clock down the right edge */}
      <View pointerEvents="box-none" style={{ position: 'absolute', top: Math.max(insets.top, 12) + 6, left: 14 + insets.left, right: 14 + insets.right, flexDirection: 'row', alignItems: 'center', gap: 10 }}>
        <MapSizeButton full onPress={onClose} />
        {title ? <View pointerEvents="none" style={s.name}><Text style={s.nameText} numberOfLines={1} maxFontSizeMultiplier={1.3}>{title}</Text></View> : null}
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  round: { width: 48, height: 48, borderRadius: 24, alignItems: 'center', justifyContent: 'center', backgroundColor: '#FFFFFF', shadowColor: '#000', shadowOpacity: 0.25, shadowRadius: 8, shadowOffset: { width: 0, height: 3 }, elevation: 5 },
  name: { flexShrink: 1, height: 48, borderRadius: 24, paddingHorizontal: 18, justifyContent: 'center', backgroundColor: '#FFFFFF', shadowColor: '#000', shadowOpacity: 0.25, shadowRadius: 8, shadowOffset: { width: 0, height: 3 }, elevation: 5 },
  nameText: { color: '#1B1A17', fontSize: 17, fontWeight: '800' },
});
