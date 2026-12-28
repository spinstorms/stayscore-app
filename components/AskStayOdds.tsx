/**
 * Ask StayOdds: describe the stay in your own words ("quiet adults-only beach hotel in Bali that guests rate above
 * critics"). On-device AI turns it into filters, the app picks matching hotels from its own data and ranks them by
 * real scores, then the AI adds one line on why each fits. Nothing leaves the phone and no figure is invented.
 */
import { Ionicons } from '../lib/SystemIcon';
import { useRouter } from 'expo-router';
import React, { useEffect, useState } from 'react';
import { ActivityIndicator, Platform, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { Modal } from './SheetModal';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useSafeAreaInsets } from '../lib/safeArea';
import { lightImpact } from '../lib/haptics';
import { t } from '../lib/i18n';
import { askReasons, askSearch, askUnsurePlace, primeAsk, fixPlaceTypos, queryToFilters, whyEachFits, askAllShownPlace } from '../lib/onDeviceAI';
import { nightsFromWords } from '../lib/planLikeOliver';
import { useStayOdds } from '../lib/store';
import { Text } from '../lib/TText';
import { useThemeColors } from '../lib/theme';
import type { Hotel } from '../lib/types';
import { HotelPhotoCard } from './HotelPhotoCard';


/** iOS: SafeAreaView (top, sides, bottom) inside the sheet; Android keeps its own padding from the window insets. */
function SheetBox({ style, children }: { style: any; children: React.ReactNode }) {
  if (Platform.OS === 'ios') return <SafeAreaView edges={['top', 'left', 'right', 'bottom']} style={style}>{children}</SafeAreaView>;
  return <View style={style}>{children}</View>;
}

export function AskStayOdds({ query: asked, visible, onClose }: { query: string; visible: boolean; onClose: () => void }) {
  // a "Did you mean" tap asks again with the place put right, inside the same sheet
  const [query, setQuery] = useState(asked);
  useEffect(() => setQuery(asked), [asked, visible]);
  const [unsure, setUnsure] = useState<{ asked: string; options: string[] } | null>(null);
  const { hotels } = useStayOdds();
  const { colors } = useThemeColors();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const [state, setState] = useState<'idle' | 'busy' | 'done' | 'error'>('idle');
  const [results, setResults] = useState<Hotel[]>([]);
  const [why, setWhy] = useState<Record<string, string>>({});
  const [gridW, setGridW] = useState(0);
  const [allShown, setAllShown] = useState<string | null>(null);

  useEffect(() => {
    if (!visible || !query.trim()) return;
    let live = true;
    setState('busy');
    setResults([]);
    setWhy({});
    (async () => {
      try {
        // the phone's AI turns the sentence into filters; if it can't answer, the plain-words filters still find hotels
        const [f] = await Promise.all([queryToFilters(fixPlaceTypos(query, hotels)).catch(() => null), primeAsk()]);
        // class, price and features asked for are checked against our own data (lib/askRules.ts): fewer hotels, never wrong ones
        const list = askSearch(query, hotels, f, 8);
        if (!live) return;
        setResults(list);
        // the reasons from our own data show straight away; the phone's AI may put them better a moment later
        const plain = askReasons(list);
        setWhy(plain);
        setUnsure(list.length ? null : askUnsurePlace());
        setAllShown(list.length ? null : askAllShownPlace());
        setState('done');
        const w = await whyEachFits(query, list).catch(() => ({}));
        if (live) setWhy({ ...plain, ...w });
      } catch {
        if (live) setState('error');
      }
    })();
    return () => {
      live = false;
    };
  }, [visible, query, hotels]);

  const ink = colors.inkPrimary;
  const sub = colors.inkMuted;
  const bg = colors.sand;
  const card = colors.bgWhite;
  const border = colors.border;

  return (
    <Modal visible={visible} animationType="slide" presentationStyle="pageSheet" onRequestClose={onClose}>
      {/* iOS: a native safe-area box measures what really overlaps this sheet (Oliver 9 Dec, iPad: the close button and
          the message sat under the time/Wi-Fi pill in the top-right corner); on iPhone's card-style sheet that's nothing */}
      <SheetBox style={{ flex: 1, backgroundColor: bg, paddingTop: Platform.OS === 'android' ? insets.top + 12 : 16, paddingBottom: Platform.OS === 'android' ? insets.bottom : 0 }}>
        <View style={s.head}>
          <Ionicons name="sparkles" size={20} color="#C2410C" />
          <Text style={[s.title, { color: ink }]}>{t('Ask StayOdds')}</Text>
          <Pressable onPress={onClose} hitSlop={12} accessibilityLabel={t('Close')}>
            <Ionicons name="close-circle" size={28} color={sub} />
          </Pressable>
        </View>
        <Text style={[s.query, { color: sub }]} numberOfLines={3}>
          “{query.trim()}”
        </Text>
        <ScrollView contentContainerStyle={{ padding: 16, gap: 12 }}>
          {state === 'busy' ? <ActivityIndicator color="#C2410C" style={{ marginTop: 30 }} /> : null}
          {state === 'error' ? <Text style={[s.empty, { color: sub }]}>{t('Couldn’t answer that just now. Please try again.')}</Text> : null}
          {state === 'done' && !results.length && unsure ? (
            // not sure where you meant: offer the closest places and hotels instead of hotels from anywhere
            <View style={{ gap: 12, marginTop: 18 }}>
              <Text style={[s.empty, { color: ink, marginTop: 0 }]}>
                {unsure.options.length
                  ? t('Not sure where “{0}” is. Did you mean:', { 0: unsure.asked })
                  : t('StayOdds doesn’t have hotels in “{0}” yet. Try a nearby town or the country.', { 0: unsure.asked })}
              </Text>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: 10 }}>
                {unsure.options.map((o) => (
                  <Pressable
                    key={o}
                    accessibilityRole="button"
                    onPress={() => {
                      lightImpact();
                      const re = new RegExp(unsure.asked.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
                      setQuery(re.test(query) ? query.replace(re, o) : `${query.trim()} ${o}`);
                    }}
                    style={({ pressed }) => ({ paddingHorizontal: 16, paddingVertical: 10, borderRadius: 999, backgroundColor: '#E8501A', opacity: pressed ? 0.8 : 1 })}
                  >
                    <Text style={{ color: '#FFFFFF', fontSize: 16, fontWeight: '800' }}>{o}</Text>
                  </Pressable>
                ))}
              </View>
            </View>
          ) : null}
          {state === 'done' && !results.length && !unsure ? <Text style={[s.empty, { color: sub }]}>{allShown ? t('That’s every StayOdds hotel in {0} we have. Try another place.', { 0: allShown.replace(/\b\w/g, (c) => c.toUpperCase()) }) : t('No StayOdds hotels match that yet. Try fewer details.')}</Text> : null}
          <View style={{ gap: 14, flexDirection: 'row', flexWrap: 'wrap' }} onLayout={(e) => setGridW(Math.floor(e.nativeEvent.layout.width))}>
            {gridW ? results.map((h) => (
              <HotelPhotoCard key={h.id} h={h} width={gridW >= 620 ? Math.floor((gridW - 14) / 2) : gridW} ratio={0.6} note={why[h.id]} onPress={() => { lightImpact(); onClose(); router.push({ pathname: '/hotel/[id]', params: { id: h.id } }); }} />
            )) : null}
          </View>
          {state === 'done' && results.length ? <Text style={[s.note, { color: sub }]}>{t('Picked and ranked from StayOdds scores. Written on your device.')}</Text> : null}
          {/* a whole trip ("a week in Thailand"): offer a route of Oliver's own stays */}
          {state !== 'busy' && nightsFromWords(query) != null ? (
            <Pressable onPress={() => { lightImpact(); onClose(); router.push({ pathname: '/plan-like-oliver', params: { q: query.trim() } } as never); }} style={[s.card, { backgroundColor: '#E8501A', borderColor: '#E8501A', alignItems: 'center', padding: 14 }]}>
              <Ionicons name="map" size={22} color="#fff" />
              <View style={{ flex: 1 }}><Text style={[s.name, { color: '#fff' }]}>{t('Plan it like Uncharted Itinerary')}</Text><Text style={[s.loc, { color: 'rgba(255,255,255,0.9)' }]}>{t('A route of hotels we stayed in and filmed')}</Text></View>
              <Ionicons name="chevron-forward" size={20} color="#fff" />
            </Pressable>
          ) : null}
        </ScrollView>
      </SheetBox>
    </Modal>
  );
}

const s = StyleSheet.create({
  head: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 16 },
  title: { flex: 1, fontSize: 22, fontWeight: '800' },
  query: { fontSize: 16, fontStyle: 'italic', paddingHorizontal: 16, marginTop: 6 },
  card: { flexDirection: 'row', gap: 12, borderWidth: 1, borderRadius: 16, padding: 10 },
  photo: { width: 96, height: 96, borderRadius: 12 },
  name: { flex: 1, fontSize: 17, fontWeight: '700' },
  loc: { fontSize: 14 },
  why: { fontSize: 15, lineHeight: 20, marginTop: 2 },
  empty: { fontSize: 16, textAlign: 'center', marginTop: 30 },
  note: { fontSize: 12, textAlign: 'center', marginTop: 4 },
});
