import React, { useEffect, useRef, useState } from 'react';
import {
  FlatList,
  Image,
  Modal,
  NativeScrollEvent,
  NativeSyntheticEvent,
  Pressable,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { t } from '../lib/i18n';

/** Larger copy of a gallery photo for full-screen viewing (same host, no extra cost to us). */
export function bigPhoto(u: string): string {
  return u.includes('bstatic.com') ? u.replace(/\/max\d+(x\d+)?\//, '/max1280x900/') : u;
}

/** Full-screen, swipeable viewer for every photo of a hotel. */
export function PhotoViewerModal({
  photos,
  start,
  name,
  onClose,
}: {
  photos: string[];
  start: number | null;
  name: string;
  onClose: () => void;
}) {
  const { width, height } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const [i, setI] = useState(start ?? 0);
  const list = useRef<FlatList<string>>(null);
  const strip = useRef<FlatList<string>>(null);

  useEffect(() => {
    if (start != null) setI(start);
  }, [start]);

  const go = (k: number) => {
    const n = (k + photos.length) % photos.length;
    setI(n);
    list.current?.scrollToIndex({ index: n, animated: true });
  };
  useEffect(() => {
    if (start == null) return;
    strip.current?.scrollToIndex({ index: i, animated: true, viewPosition: 0.5 });
  }, [i, start]);

  const onEnd = (e: NativeSyntheticEvent<NativeScrollEvent>) => {
    const n = Math.round(e.nativeEvent.contentOffset.x / width);
    if (n !== i) setI(n);
  };

  return (
    <Modal visible={start != null} animationType="fade" onRequestClose={onClose} supportedOrientations={['portrait', 'landscape']}>
      <View style={[s.wrap, { paddingTop: insets.top, paddingBottom: insets.bottom }]}>
        <View style={s.top}>
          <Text style={s.cap} numberOfLines={1}>
            {name} · {i + 1} / {photos.length}
          </Text>
          <Pressable onPress={onClose} style={s.close} accessibilityRole="button">
            <Text style={s.closeTxt}>{t('Close ✕')}</Text>
          </Pressable>
        </View>
        {start != null ? (
          <FlatList
            ref={list}
            data={photos}
            horizontal
            pagingEnabled
            initialScrollIndex={start}
            getItemLayout={(_, k) => ({ length: width, offset: width * k, index: k })}
            showsHorizontalScrollIndicator={false}
            onMomentumScrollEnd={onEnd}
            keyExtractor={(u, k) => `${k}-${u}`}
            style={{ flex: 1 }}
            renderItem={({ item, index }) => (
              <View style={{ width, flex: 1, justifyContent: 'center' }}>
                <Image
                  source={{ uri: bigPhoto(item) }}
                  style={{ width, height: Math.min(height * 0.7, width * 0.8) }}
                  resizeMode="contain"
                  accessibilityLabel={`${name}, ${t('photo')} ${index + 1}`}
                />
              </View>
            )}
          />
        ) : null}
        {photos.length > 1 && width >= 700 ? (
          <>
            <Pressable onPress={() => go(i - 1)} style={[s.nav, { left: 14 }]} accessibilityLabel={t('Previous photo')}>
              <Text style={s.navTxt}>‹</Text>
            </Pressable>
            <Pressable onPress={() => go(i + 1)} style={[s.nav, { right: 14 }]} accessibilityLabel={t('Next photo')}>
              <Text style={s.navTxt}>›</Text>
            </Pressable>
          </>
        ) : null}
        <FlatList
          ref={strip}
          data={photos}
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={s.strip}
          keyExtractor={(u, k) => `s${k}-${u}`}
          getItemLayout={(_, k) => ({ length: 72, offset: 12 + 72 * k, index: k })}
          onScrollToIndexFailed={() => {}}
          renderItem={({ item, index }) => (
            <Pressable onPress={() => go(index)} accessibilityLabel={`${t('Photo')} ${index + 1}`}>
              <Image source={{ uri: item }} style={[s.thumb, index === i && s.thumbOn]} />
            </Pressable>
          )}
        />
      </View>
    </Modal>
  );
}

const s = StyleSheet.create({
  wrap: { flex: 1, backgroundColor: '#0C0A08' },
  top: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 16, paddingVertical: 10, gap: 12 },
  cap: { color: '#fff', fontSize: 15, fontWeight: '600', flex: 1 },
  close: { backgroundColor: 'rgba(255,255,255,0.14)', borderRadius: 999, paddingHorizontal: 14, paddingVertical: 7 },
  closeTxt: { color: '#fff', fontWeight: '700' },
  nav: {
    position: 'absolute',
    top: '45%',
    width: 52,
    height: 52,
    borderRadius: 26,
    backgroundColor: 'rgba(255,255,255,0.16)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  navTxt: { color: '#fff', fontSize: 30, lineHeight: 34 },
  strip: { gap: 8, paddingHorizontal: 12, paddingVertical: 12 },
  thumb: { width: 64, height: 44, borderRadius: 8, opacity: 0.55 },
  thumbOn: { opacity: 1, borderWidth: 2, borderColor: '#E8501A' },
});
