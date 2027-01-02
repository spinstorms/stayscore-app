import { useFootInPopUp } from '../../lib/navButtons';
import { Ionicons } from '../../lib/SystemIcon';
import React, { useState } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, View, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from '../../lib/safeArea';
import { lightImpact } from '../../lib/haptics';
import { cleanShortTitle, type HotelShortItem } from '../../lib/hotelShorts';
import { dateLocale, t } from '../../lib/i18n';
import { Text } from '../../lib/TText';
import { Image } from '../SafeImage';
import { SmoothShade } from '../SmoothShade';
import { YouTubeFrame } from './YouTubeFrame';

const when = (d?: string) => {
  if (!d) return '';
  const x = new Date(d);
  return Number.isNaN(x.getTime()) ? '' : x.toLocaleDateString(dateLocale(), { day: 'numeric', month: 'short' });
};

/**
 * Our Shorts from a hotel, as a row of tall posters like YouTube's own Shorts shelf (Oliver 14 Dec 2026: one narrow
 * player stranded in a wide card, title cut off, and only one of the 13). Tap one and it plays full screen, with the
 * next and previous ones a tap away.
 */
export function ShortsShelf({
  shorts,
  ink,
  sub,
  card,
  border,
  title,
  posterW = 150,
}: {
  shorts: HotelShortItem[];
  ink: string;
  sub: string;
  card: string;
  border: string;
  title?: string;
  posterW?: number;
}) {
  const [at, setAt] = useState<number | null>(null);
  if (!shorts.length) return null;
  const posterH = Math.round((posterW * 16) / 9);
  return (
    <View style={[st.wrap, { backgroundColor: card, borderColor: border }]}>
      <View style={st.head}>
        <Ionicons name="logo-youtube" size={18} color="#FF2D2D" />
        <Text style={[st.title, { color: ink }]} numberOfLines={1}>
          {title ?? t('Our Shorts')}
        </Text>
        <Text style={[st.count, { color: sub }]}>{shorts.length}</Text>
      </View>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 10, paddingHorizontal: 14, paddingBottom: 14 }}>
        {shorts.map((s, i) => (
          <Pressable
            key={s.id}
            onPress={() => {
              lightImpact();
              setAt(i);
            }}
            accessibilityRole="button"
            accessibilityLabel={`${t('Play')}: ${cleanShortTitle(s.title)}`}
            style={({ pressed }) => [{ width: posterW, height: posterH, borderRadius: 16, overflow: 'hidden', backgroundColor: '#111' }, pressed && { opacity: 0.85, transform: [{ scale: 0.98 }] }]}
          >
            {/* YouTube's 16:9 frames hold the upright Short in the middle: cover crops straight to it */}
            <Image
              source={{ uri: `https://i.ytimg.com/vi/${s.id}/hq720.jpg` }}
              placeholder={{ uri: `https://i.ytimg.com/vi/${s.id}/hqdefault.jpg` }}
              placeholderContentFit="cover"
              style={StyleSheet.absoluteFill}
              contentFit="cover"
              cachePolicy="memory-disk"
            />
            <SmoothShade stops={[[0, 0.25], [0.45, 0], [1, 0.85]]} />
            <View style={st.play}>
              <Ionicons name="play" size={14} color="#FFFFFF" style={{ marginLeft: 2 }} />
            </View>
            <View style={{ position: 'absolute', left: 10, right: 10, bottom: 10, gap: 2 }}>
              <Text style={st.posterTitle} numberOfLines={3}>
                {cleanShortTitle(s.title)}
              </Text>
              {s.date ? <Text style={st.posterDate}>{when(s.date)}</Text> : null}
            </View>
          </Pressable>
        ))}
      </ScrollView>
      <ShortPlayer shorts={shorts} at={at} setAt={setAt} />
    </View>
  );
}

function ShortPlayer({ shorts, at, setAt }: { shorts: HotelShortItem[]; at: number | null; setAt: (n: number | null) => void }) {
  const { width, height } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const s = at != null ? shorts[at] : null;
  useFootInPopUp(s != null, true);
  // the tallest upright 9:16 frame that fits, under the close row and above the next/previous row
  const h = Math.min(height - insets.top - insets.bottom - 140, ((width - 32) * 16) / 9);
  const w = (h * 9) / 16;
  const nav = (d: number) => {
    if (at == null) return;
    lightImpact();
    setAt((at + d + shorts.length) % shorts.length);
  };
  return (
    <Modal
      visible={s != null}
      animationType="fade"
      onRequestClose={() => setAt(null)}
      supportedOrientations={['portrait', 'landscape', 'landscape-left', 'landscape-right']}
      statusBarTranslucent
    >
      <View style={{ flex: 1, backgroundColor: '#000', alignItems: 'center', justifyContent: 'center', paddingTop: insets.top, paddingBottom: insets.bottom }}>
        <Pressable onPress={() => setAt(null)} hitSlop={12} accessibilityRole="button" accessibilityLabel={t('Close')} style={[st.close, { top: insets.top + 12 }]}>
          <Ionicons name="close" size={22} color="#FFFFFF" />
        </Pressable>
        {s ? (
          <>
            <View style={{ width: w, height: h, borderRadius: 18, overflow: 'hidden', backgroundColor: '#111' }}>
              <YouTubeFrame key={s.id} id={s.id} />
            </View>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 16, marginTop: 14, width: Math.max(w, 300), maxWidth: width - 32 }}>
              {shorts.length > 1 ? (
                <Pressable onPress={() => nav(-1)} hitSlop={10} accessibilityRole="button" accessibilityLabel={t('Previous')} style={st.navBtn}>
                  <Ionicons name="chevron-back" size={20} color="#FFFFFF" />
                </Pressable>
              ) : null}
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text style={{ color: '#FFFFFF', fontSize: 15, fontWeight: '800' }} numberOfLines={2}>
                  {cleanShortTitle(s.title)}
                </Text>
                {shorts.length > 1 ? (
                  <Text style={{ color: '#B8B0A8', fontSize: 12.5, fontWeight: '700', marginTop: 2 }}>{`${(at ?? 0) + 1} / ${shorts.length}`}</Text>
                ) : null}
              </View>
              {shorts.length > 1 ? (
                <Pressable onPress={() => nav(1)} hitSlop={10} accessibilityRole="button" accessibilityLabel={t('Next')} style={st.navBtn}>
                  <Ionicons name="chevron-forward" size={20} color="#FFFFFF" />
                </Pressable>
              ) : null}
            </View>
          </>
        ) : null}
      </View>
    </Modal>
  );
}

const st = StyleSheet.create({
  wrap: { borderRadius: 20, borderWidth: 1, overflow: 'hidden' },
  head: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 14, paddingTop: 14, paddingBottom: 10 },
  title: { flex: 1, fontSize: 16, fontWeight: '900' },
  count: { fontSize: 13, fontWeight: '800' },
  play: { position: 'absolute', top: 10, right: 10, width: 28, height: 28, borderRadius: 14, backgroundColor: 'rgba(0,0,0,0.45)', alignItems: 'center', justifyContent: 'center' },
  posterTitle: { color: '#FFFFFF', fontSize: 13, fontWeight: '800', lineHeight: 17 },
  posterDate: { color: '#D8D0C8', fontSize: 11, fontWeight: '700' },
  close: { position: 'absolute', left: 16, zIndex: 2, width: 40, height: 40, borderRadius: 20, backgroundColor: 'rgba(255,255,255,0.16)', alignItems: 'center', justifyContent: 'center' },
  navBtn: { width: 40, height: 40, borderRadius: 20, backgroundColor: 'rgba(255,255,255,0.16)', alignItems: 'center', justifyContent: 'center' },
});
