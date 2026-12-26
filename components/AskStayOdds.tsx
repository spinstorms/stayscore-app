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
import { resolveHotelPhotoSource } from '../lib/bundledMedia';
import { lightImpact } from '../lib/haptics';
import { t } from '../lib/i18n';
import { askSearch, askUnsurePlace, fixPlaceTypos, queryToFilters, whyEachFits, askAllShownPlace } from '../lib/onDeviceAI';
import { nightsFromWords } from '../lib/planLikeOliver';
import { computeStayOdds } from '../lib/scoring';
import { useStayOdds } from '../lib/store';
import { Text } from '../lib/TText';
import { useThemeColors } from '../lib/theme';
import type { Hotel } from '../lib/types';
import { BrandPlate } from './BrandPlate';
import { Image } from './SafeImage';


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
        const f = await queryToFilters(fixPlaceTypos(query, hotels)).catch(() => null);
        // the model's filters first, then looser ones (askSearch), so a sensible request always finds hotels
        const list = askSearch(query, hotels, f, 8);
        if (!live) return;
        setResults(list);
        setUnsure(list.length ? null : askUnsurePlace());
        setAllShown(list.length ? null : askAllShownPlace());
        setState('done');
        const w = await whyEachFits(query, list).catch(() => ({}));
        if (live) setWhy(w);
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
  const bg = colors.bgCanvas;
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
          {results.map((h) => {
            const o = computeStayOdds(h);
            return (
              <Pressable
                key={h.id}
                onPress={() => {
                  lightImpact();
                  onClose();
                  router.push({ pathname: '/hotel/[id]', params: { id: h.id } });
                }}
                style={[s.card, { backgroundColor: card, borderColor: border }]}
              >
                <Image source={resolveHotelPhotoSource(h.id, h.thumbnail) as any} style={s.photo} contentFit="cover" />
                <View style={{ flex: 1, minWidth: 0, gap: 4 }}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                    <BrandPlate brand={h.brand} hotelId={h.id} height={14} maxWidth={64} />
                    <Text style={[s.name, { color: ink }]} numberOfLines={2}>
                      {h.name}
                    </Text>
                  </View>
                  <Text style={[s.loc, { color: sub }]} numberOfLines={2}>
                    {[h.location, h.country].filter(Boolean).join(', ')}
                    {o.overallIndex != null ? `  ·  ${Math.round(o.overallIndex)}%` : ''}
                  </Text>
                  {why[h.id] ? (
                    <Text style={[s.why, { color: ink }]}>{why[h.id]}</Text>
                  ) : h.standout ? (
                    // no line from the phone's AI (older phones, simulator): what guests love about it, from our data,
                    // so the card isn't a name and an empty half (QA 12 Dec 2026)
                    <Text style={[s.why, { color: ink, opacity: 0.85 }]} numberOfLines={3}>{t(h.standout)}</Text>
                  ) : null}
                </View>
              </Pressable>
            );
          })}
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
