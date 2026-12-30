import React, { useEffect, useRef, useState } from 'react';
import { FlatList, Modal, NativeScrollEvent, NativeSyntheticEvent, Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { Image } from './SafeImage';
import { useDarkFootInPopUp } from '../lib/navButtons';
import { useOverlayStatusBar } from '../lib/useScreenStatusBar';
import { Text } from '../lib/TText';
import { useSafeAreaInsets } from '../lib/safeArea';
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
  const { width: winW, height } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  // keep the photos, Close and the arrows clear of the iPhone Duo's side rail and any notch or camera
  const width = Math.max(240, winW - insets.left - insets.right);
  const [i, setI] = useState(start ?? 0);
  const list = useRef<FlatList<string>>(null);
  const strip = useRef<FlatList<string>>(null);

  useEffect(() => {
    if (start != null) setI(start);
  }, [start]);

  // iOS asks the page under the viewer for the clock's colour, so the page goes white while the black gallery is open
  useOverlayStatusBar(start != null, 'light');
  useDarkFootInPopUp(start != null);

  const go = (k: number) => {
    const n = (k + photos.length) % photos.length;
    setI(n);
    list.current?.scrollToIndex({ index: n, animated: true });
  };
  useEffect(() => {
    if (start == null) return;
    // centre the chosen thumbnail, clamped to the strip's ends: scrollToIndex centred the first one past the start,
    // so it opened cut at the left edge (QA 12 Dec 2026)
    const contentW = 24 + 76 * photos.length - 8;
    const want = 12 + 76 * i - (width - 68) / 2;
    const offset = Math.max(0, Math.min(want, contentW - width));
    strip.current?.scrollToOffset({ offset, animated: true });
  }, [i, start, width, photos.length]);

  const onEnd = (e: NativeSyntheticEvent<NativeScrollEvent>) => {
    const n = Math.round(e.nativeEvent.contentOffset.x / width);
    if (n !== i) setI(n);
  };

  // Explicit stage height so the thumbnail FlatList never splits the screen 50/50 and crushes photos
  const [shown, setShown] = useState(false);
  useEffect(() => { if (start == null) setShown(false); }, [start]);
  const topBarH = 54;
  const stripH = photos.length > 1 ? 78 : 0;
  const stageH = Math.max(240, height - insets.top - insets.bottom - topBarH - stripH);

  return (
    <Modal
      visible={start != null}
      animationType="fade"
      presentationStyle="fullScreen"
      statusBarTranslucent
      onShow={() => setShown(true)}
      onDismiss={() => setShown(false)}
      onRequestClose={onClose}
      supportedOrientations={['portrait', 'landscape']}
    >
      {/* light status bar on the black gallery (it kept the page's dark one, QA 12 Dec 2026). As in BedsideClock, the
          full-screen modal only follows a status bar change made once it is showing */}
      {shown && start != null ? <StatusBar style="light" animated /> : null}
      <View style={[s.wrap, { paddingTop: insets.top, paddingBottom: insets.bottom, paddingLeft: insets.left, paddingRight: insets.right }]}>
        <View style={s.top}>
          <Text style={s.cap} numberOfLines={1}>
            {name} · {i + 1} / {photos.length}
          </Text>
          <Pressable onPress={onClose} style={s.close} accessibilityRole="button">
            <Text style={s.closeTxt}>{t('Close ✕')}</Text>
          </Pressable>
        </View>
        {start != null ? (
          <View style={[s.stage, { height: stageH }]}>
            <FlatList
              ref={list}
              data={photos}
              horizontal
              pagingEnabled
              initialScrollIndex={start}
              // the photo you look at and its neighbours, not the whole gallery at once
              initialNumToRender={1}
              maxToRenderPerBatch={2}
              windowSize={3}
              getItemLayout={(_, k) => ({ length: width, offset: width * k, index: k })}
              showsHorizontalScrollIndicator={false}
              onMomentumScrollEnd={onEnd}
              keyExtractor={(u, k) => `${k}-${u}`}
              style={{ flex: 1 }}
              renderItem={({ item, index }) => (
                <View style={[s.slide, { width, height: stageH }]}>
                  <Image
                    // the page's own copy shows at once: the viewer used to download every photo a second time
                    source={{ uri: bigPhoto(item) }}
                    placeholder={{ uri: item }}
                    placeholderContentFit="contain"
                    cachePolicy="memory-disk"
                    style={{ width: width - 20, height: stageH - 12, borderRadius: 14 }}
                    contentFit="contain"
                    accessibilityLabel={`${name}, ${t('photo')} ${index + 1}`}
                  />
                </View>
              )}
            />
            {photos.length > 1 && winW >= 600 ? (
              <>
                <Pressable accessibilityRole="button" onPress={() => go(i - 1)} style={[s.nav, { left: 14 }]} accessibilityLabel={t('Previous photo')}>
                  <Text style={s.navTxt}>‹</Text>
                </Pressable>
                <Pressable accessibilityRole="button" onPress={() => go(i + 1)} style={[s.nav, { right: 14 }]} accessibilityLabel={t('Next photo')}>
                  <Text style={s.navTxt}>›</Text>
                </Pressable>
              </>
            ) : null}
          </View>
        ) : null}
        {photos.length > 1 ? (
          <View style={s.stripWrap}>
            <FlatList
              ref={strip}
              data={photos}
              horizontal
              showsHorizontalScrollIndicator={false}
              style={s.stripList}
              contentContainerStyle={s.strip}
              keyExtractor={(u, k) => `s${k}-${u}`}
              getItemLayout={(_, k) => ({ length: 76, offset: 12 + 76 * k, index: k })}
              initialNumToRender={12}
              windowSize={5}
              onScrollToIndexFailed={() => {}}
              renderItem={({ item, index }) => (
                <Pressable accessibilityRole="button" onPress={() => go(index)} accessibilityLabel={`${t('Photo')} ${index + 1}`}>
                  <Image source={{ uri: item }} style={[s.thumb, index === i && s.thumbOn]} contentFit="cover" cachePolicy="memory-disk" />
                </Pressable>
              )}
            />
          </View>
        ) : null}
      </View>
    </Modal>
  );
}

const s = StyleSheet.create({
  wrap: { flex: 1, backgroundColor: '#0C0A08' },
  top: { height: 54, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 16, gap: 12 },
  cap: { color: '#fff', fontSize: 15, fontWeight: '600', flex: 1 },
  close: { backgroundColor: 'rgba(255,255,255,0.14)', borderRadius: 999, paddingHorizontal: 14, paddingVertical: 7 },
  closeTxt: { color: '#fff', fontWeight: '700' },
  stage: { position: 'relative', justifyContent: 'center' },
  slide: { alignItems: 'center', justifyContent: 'center' },
  nav: {
    position: 'absolute',
    top: '50%',
    marginTop: -26,
    width: 52,
    height: 52,
    borderRadius: 26,
    backgroundColor: 'rgba(255,255,255,0.18)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  navTxt: { color: '#fff', fontSize: 30, lineHeight: 34 },
  stripWrap: { height: 78, flexGrow: 0, flexShrink: 0, justifyContent: 'center' },
  stripList: { flexGrow: 0 },
  strip: { gap: 8, paddingHorizontal: 12, alignItems: 'center' },
  thumb: { width: 68, height: 48, borderRadius: 8, opacity: 0.55 },
  thumbOn: { opacity: 1, borderWidth: 2, borderColor: '#E8501A' },
});
