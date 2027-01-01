/**
 * "Plan together" on the trip page (SharePlay, build 1.3.4+, iPhone and iPad).
 * - No session: a coral "Plan together" pill with the SharePlay glyph.
 * - In a session: a slim live card, "Planning with 2 people", and the shared hotels with photo, brand logo,
 *   StayOdds % and everyone's hearts. Tapping a hotel opens it on every phone; + adds a hotel for everyone.
 * Shows nothing on Android, the web and builds without the SharePlay module.
 */
import { Ionicons } from '../lib/SystemIcon';
import { SymbolView } from 'expo-symbols';
import React, { useMemo, useState } from 'react';
import { FlatList, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { Modal } from './SheetModal';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useSafeAreaInsets } from '../lib/safeArea';
import { resolveHotelPhotoSource } from '../lib/bundledMedia';
import { lightImpact, selectionTick } from '../lib/haptics';
import { t } from '../lib/i18n';
import { votesFor } from '../lib/sharePlay';
import { computeStayOdds } from '../lib/scoring';
import { SHOWCASE_TRIP_ID, useStayOdds, type TripCollection } from '../lib/store';
import { Text, TextInput } from '../lib/TText';
import { useThemeColors } from '../lib/theme';
import { baseHotelId } from '../lib/tripExport';
import type { Hotel } from '../lib/types';
import { useSharePlayTrip } from '../lib/useSharePlayTrip';
import { BrandPlate } from './BrandPlate';
import { Image } from './SafeImage';

const CORAL = '#E8501A';

function SharePlayGlyph({ size, color }: { size: number; color: string }) {
  return (
    <SymbolView
      name="shareplay"
      size={size}
      tintColor={color}
      style={{ width: size + 4, height: size }}
      fallback={<Ionicons name="people" size={size} color={color} />}
    />
  );
}

/**
 * `trailing` (the Trip recap pill) sits at the end of the Plan together row, so the sheet doesn't carry a row of its own
 * that is mostly empty (final QA 12 Dec: an empty band between Plan together and Trip recap); without that row it gets
 * a right-aligned row of its own as before.
 */
export function SharePlayTripBar({ trip, cream = false, trailing = null }: { trip: TripCollection | null; cream?: boolean; trailing?: React.ReactNode }) {
  const sp = useSharePlayTrip(trip);
  const { hotels } = useStayOdds();
  const { isDark } = useThemeColors();
  const [adding, setAdding] = useState(false);
  const dark = isDark && !cream;
  const c = {
    card: dark ? '#221E1B' : '#FFFFFF',
    border: dark ? '#3A2F28' : 'rgba(232,80,26,0.22)',
    ink: dark ? '#F5F2EC' : '#1B1A17',
    sub: dark ? '#C2B9AD' : '#5A5249',
    tile: dark ? '#2E2824' : '#F7F0E3',
  };

  const byId = useMemo(() => {
    const m = new Map<string, Hotel>();
    for (const h of hotels) m.set(h.id, h);
    return m;
  }, [hotels]);
  // on a narrow sheet with a button beside it, the hint gets its own line under the pill
  const [rowW, setRowW] = useState(0);

  if (!sp.supported) return trailing ? <View style={styles.trailingAlone}>{trailing}</View> : null;
  const s = sp.state;

  if (!s.active) {
    if (!trip || trip.id === SHOWCASE_TRIP_ID) return trailing ? <View style={styles.trailingAlone}>{trailing}</View> : null;
    const hint = s.onCall ? t('Share this trip on your FaceTime call') : t('With FaceTime or Messages');
    const narrow = Boolean(trailing) && rowW > 0 && rowW < 500;
    return (
      <View>
      <View style={styles.pillRow} onLayout={(e) => setRowW(Math.round(e.nativeEvent.layout.width))}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('Plan together with SharePlay')}
          disabled={s.starting}
          onPress={() => {
            lightImpact();
            void sp.start();
          }}
          style={({ pressed }) => [styles.pill, { opacity: s.starting ? 0.6 : pressed ? 0.85 : 1 }]}
        >
          <SharePlayGlyph size={15} color="#FFFFFF" />
          {/* its own name: "Plan together" is the tile above it */}
          <Text style={styles.pillText}>SharePlay</Text>
        </Pressable>
        {/* final test 12 Dec, Duo closed: "With…" squeezed between the pill and Trip recap */}
        {narrow ? null : (
          <Text style={[styles.pillHint, { color: c.sub, flexShrink: 1 }]} numberOfLines={2}>
            {hint}
          </Text>
        )}
        {trailing ? <View style={{ marginLeft: 'auto' }}>{trailing}</View> : null}
      </View>
      {narrow ? (
        <Text style={[styles.pillHint, { color: c.sub, marginTop: -4, marginBottom: 8, paddingHorizontal: 4 }]}>{hint}</Text>
      ) : null}
      </View>
    );
  }

  const shared = s.trip;
  // one tile per hotel (a hotel stayed at twice is still one choice)
  const seen = new Set<string>();
  const stops: Hotel[] = [];
  for (const id of shared?.hotelIds ?? []) {
    const base = baseHotelId(id);
    const h = byId.get(base);
    if (h && !seen.has(base)) {
      seen.add(base);
      stops.push(h);
    }
  }
  const others = Math.max(0, s.participants - 1);
  let topId: string | null = null;
  let topCount = 1;
  for (const h of stops) {
    const v = votesFor(s, h.id).count;
    if (v > topCount) {
      topCount = v;
      topId = h.id;
    }
  }

  return (
    <>
    <View style={[styles.card, { backgroundColor: c.card, borderColor: c.border }]}>
      <View style={styles.head}>
        <View style={styles.glyphDot}>
          <SharePlayGlyph size={14} color="#FFFFFF" />
        </View>
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text style={[styles.headTitle, { color: c.ink }]} numberOfLines={1}>
            {s.participants >= 2 ? t('Planning with {n} people', { n: s.participants }) : t('Waiting for people to join')}
          </Text>
          <Text style={[styles.headSub, { color: c.sub }]} numberOfLines={1}>
            {shared?.name || t('Shared trip')}
            {others > 0 ? ` · ${t('Live')}` : ''}
          </Text>
        </View>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('Stop planning together')}
          hitSlop={8}
          onPress={() => {
            lightImpact();
            sp.leave();
          }}
          style={[styles.leave, { backgroundColor: c.tile }]}
        >
          <Text style={[styles.leaveText, { color: c.sub }]}>{t('Leave')}</Text>
        </Pressable>
      </View>

      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.tiles}>
        {stops.map((h) => {
          const odds = computeStayOdds(h).greatStayOdds;
          const v = votesFor(s, h.id);
          const photo = resolveHotelPhotoSource(h.id, h.thumbnail);
          return (
            <View key={h.id} style={[styles.tile, { backgroundColor: c.tile }]}>
              <Pressable accessibilityRole="button" accessibilityLabel={`${h.name}. ${t('Open for everyone')}`} onPress={() => sp.openHotel(h.id)}>
                <View style={styles.photoWrap}>
                  {photo ? <Image source={photo as never} style={StyleSheet.absoluteFill} contentFit="cover" transition={150} /> : null}
                  <BrandPlate brand={h.brand} hotelId={h.id} height={13} maxWidth={62} style={styles.plate} />
                  {odds != null ? (
                    <View style={styles.odds}>
                      <Text style={styles.oddsText}>{odds}%</Text>
                    </View>
                  ) : null}
                  {topId === h.id ? (
                    <View style={styles.fav}>
                      <Text style={styles.favText}>{t('Favourite')}</Text>
                    </View>
                  ) : null}
                </View>
                <Text style={[styles.tileName, { color: c.ink }]} numberOfLines={2}>
                  {h.name}
                </Text>
              </Pressable>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={v.mine ? t('Remove your heart') : t('Heart this hotel')}
                hitSlop={6}
                onPress={() => {
                  selectionTick();
                  sp.toggleVote(h.id);
                }}
                style={styles.heartRow}
              >
                <Ionicons name={v.mine ? 'heart' : 'heart-outline'} size={17} color={v.mine || v.count ? CORAL : c.sub} />
                <Text style={[styles.heartText, { color: v.count ? CORAL : c.sub }]}>
                  {v.count ? (v.count === 1 ? t('1 heart') : t('{n} hearts', { n: v.count })) : t('Heart it')}
                </Text>
              </Pressable>
            </View>
          );
        })}
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('Add a hotel for everyone')}
          onPress={() => {
            lightImpact();
            setAdding(true);
          }}
          style={[styles.addTile, { borderColor: c.border }]}
        >
          <View style={styles.addCircle}>
            <Ionicons name="add" size={22} color="#FFFFFF" />
          </View>
          <Text style={[styles.addText, { color: c.ink }]}>{t('Add a hotel')}</Text>
          <Text style={[styles.addSub, { color: c.sub }]}>{t('Everyone sees it')}</Text>
        </Pressable>
      </ScrollView>

      <AddHotelSheet
        visible={adding}
        onClose={() => setAdding(false)}
        hotels={hotels}
        inTrip={seen}
        dark={isDark}
        onAdd={(id) => {
          lightImpact();
          sp.addHotel(id);
        }}
      />
    </View>
    {trailing ? <View style={styles.trailingAlone}>{trailing}</View> : null}
    </>
  );
}

function AddHotelSheet({
  visible,
  onClose,
  hotels,
  inTrip,
  dark,
  onAdd,
}: {
  visible: boolean;
  onClose: () => void;
  hotels: Hotel[];
  inTrip: Set<string>;
  dark: boolean;
  onAdd: (id: string) => void;
}) {
  const [q, setQ] = useState('');
  const insets = useSafeAreaInsets();
  const bg = dark ? '#141210' : '#F7F0E3';
  const ink = dark ? '#F5F2EC' : '#1B1A17';
  const sub = dark ? '#C2B9AD' : '#5A5249';
  const field = dark ? '#2E2824' : '#FFFFFF';

  const list = useMemo(() => {
    if (!visible) return [];
    const words = q
      .toLowerCase()
      .split(/\s+/)
      .filter((w) => w.length > 1);
    const odds = (h: Hotel) => computeStayOdds(h).greatStayOdds ?? 0;
    const match = words.length
      ? hotels.filter((h) => {
          const hay = `${h.name} ${h.location} ${h.country} ${h.brand}`.toLowerCase();
          return words.every((w) => hay.includes(w));
        })
      : hotels;
    return [...match].sort((a, b) => odds(b) - odds(a)).slice(0, 50);
  }, [visible, q, hotels]);

  return (
    <Modal visible={visible} animationType="slide" presentationStyle="pageSheet" onRequestClose={onClose}>
      <View style={{ flex: 1, backgroundColor: bg, paddingTop: 16 }}>
        {/* the iPhone Duo's status rail runs down the right edge over full-width sheets: a native safe-area box keeps this bar's right-hand button clear of it (Oliver 18 Dec, Save hidden under the rail) */}
        <SafeAreaView edges={['right']} mode="padding" style={styles.sheetHead}>
          <Text style={[styles.sheetTitle, { color: ink }]}>{t('Add a hotel for everyone')}</Text>
          <Pressable accessibilityRole="button" onPress={onClose} hitSlop={10}>
            <Text style={{ color: CORAL, fontSize: 16, fontWeight: '800' }}>{t('Done')}</Text>
          </Pressable>
        </SafeAreaView>
        <View style={[styles.search, { backgroundColor: field }]}>
          <Ionicons name="search" size={16} color={sub} />
          <TextInput
            value={q}
            onChangeText={setQ}
            placeholder={t('Hotel, brand or place')}
            placeholderTextColor={sub}
            style={{ flex: 1, color: ink, fontSize: 16, paddingVertical: 10 }}
            autoCorrect={false}
            clearButtonMode="while-editing"
          />
        </View>
        <FlatList keyboardDismissMode="on-drag"
          data={list}
          keyExtractor={(h) => h.id}
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: insets.bottom + 24 }}
          renderItem={({ item: h }) => {
            const added = inTrip.has(h.id);
            const odds = computeStayOdds(h).greatStayOdds;
            const photo = resolveHotelPhotoSource(h.id, h.thumbnail);
            return (
              <Pressable
                accessibilityRole="button"
                disabled={added}
                onPress={() => onAdd(h.id)}
                style={[styles.row, { borderBottomColor: dark ? '#2E2824' : '#ECE0D3' }]}
              >
                <View style={styles.rowPhoto}>
                  {photo ? <Image source={photo as never} style={StyleSheet.absoluteFill} contentFit="cover" /> : null}
                </View>
                <View style={{ flex: 1, minWidth: 0 }}>
                  <Text style={{ color: ink, fontSize: 15, fontWeight: '800' }} numberOfLines={1}>
                    {h.name}
                  </Text>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 3 }}>
                    <BrandPlate brand={h.brand} hotelId={h.id} height={12} maxWidth={56} style={{ borderWidth: dark ? 0 : StyleSheet.hairlineWidth, borderColor: '#E5DCCF' }} />
                    <Text style={{ color: sub, fontSize: 13, flexShrink: 1 }} numberOfLines={1}>
                      {[h.location, h.country].filter(Boolean).join(', ')}
                    </Text>
                  </View>
                </View>
                {odds != null ? <Text style={{ color: CORAL, fontSize: 15, fontWeight: '900' }}>{odds}%</Text> : null}
                <View style={[styles.rowAdd, { backgroundColor: added ? (dark ? '#173123' : '#DCFCE7') : CORAL }]}>
                  <Ionicons name={added ? 'checkmark' : 'add'} size={16} color={added ? (dark ? '#86EFAC' : '#166534') : '#FFFFFF'} />
                </View>
              </Pressable>
            );
          }}
        />
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  pillRow: { flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 12 },
  trailingAlone: { flexDirection: 'row', justifyContent: 'flex-end', marginBottom: 8 },
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    backgroundColor: CORAL,
    borderRadius: 999,
    paddingHorizontal: 14,
    paddingVertical: 8,
    shadowColor: CORAL,
    shadowOpacity: 0.3,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 3 },
  },
  pillText: { color: '#FFFFFF', fontSize: 14, fontWeight: '800' },
  pillHint: { fontSize: 12.5, fontWeight: '600', flexShrink: 1 },
  card: { borderRadius: 20, borderWidth: 1, paddingTop: 12, paddingBottom: 12, marginBottom: 14, overflow: 'hidden' },
  head: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 14 },
  glyphDot: { width: 30, height: 30, borderRadius: 15, backgroundColor: CORAL, alignItems: 'center', justifyContent: 'center' },
  headTitle: { fontSize: 15.5, fontWeight: '900' },
  headSub: { fontSize: 12.5, fontWeight: '600', marginTop: 1 },
  leave: { borderRadius: 999, paddingHorizontal: 11, paddingVertical: 5 },
  leaveText: { fontSize: 12.5, fontWeight: '800' },
  tiles: { paddingHorizontal: 14, paddingTop: 12, gap: 10 },
  tile: { width: 150, borderRadius: 16, overflow: 'hidden', paddingBottom: 8 },
  photoWrap: { width: 150, height: 98, backgroundColor: '#2A2420', overflow: 'hidden' },
  plate: { position: 'absolute', left: 7, top: 7 },
  odds: { position: 'absolute', right: 7, top: 7, backgroundColor: CORAL, borderRadius: 999, paddingHorizontal: 7, paddingVertical: 2 },
  oddsText: { color: '#FFFFFF', fontSize: 12.5, fontWeight: '900' },
  fav: { position: 'absolute', left: 7, bottom: 7, backgroundColor: 'rgba(0,0,0,0.6)', borderRadius: 999, paddingHorizontal: 8, paddingVertical: 2 },
  favText: { color: '#FFFFFF', fontSize: 11, fontWeight: '800' },
  tileName: { fontSize: 13.5, fontWeight: '800', paddingHorizontal: 9, marginTop: 7, minHeight: 34 },
  heartRow: { flexDirection: 'row', alignItems: 'center', gap: 5, paddingHorizontal: 9, marginTop: 4 },
  heartText: { fontSize: 12.5, fontWeight: '800' },
  addTile: { width: 120, borderRadius: 16, borderWidth: 1.5, borderStyle: 'dashed', alignItems: 'center', justifyContent: 'center', padding: 10, gap: 6 },
  addCircle: { width: 40, height: 40, borderRadius: 20, backgroundColor: CORAL, alignItems: 'center', justifyContent: 'center' },
  addText: { fontSize: 13.5, fontWeight: '800', textAlign: 'center' },
  addSub: { fontSize: 11.5, fontWeight: '600', textAlign: 'center' },
  sheetHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 18, marginBottom: 12 },
  sheetTitle: { fontSize: 20, fontWeight: '900', flexShrink: 1 },
  search: { flexDirection: 'row', alignItems: 'center', gap: 8, marginHorizontal: 16, marginBottom: 8, borderRadius: 12, paddingHorizontal: 12 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 10, borderBottomWidth: StyleSheet.hairlineWidth },
  rowPhoto: { width: 54, height: 54, borderRadius: 12, overflow: 'hidden', backgroundColor: '#2A2420' },
  rowAdd: { width: 30, height: 30, borderRadius: 15, alignItems: 'center', justifyContent: 'center' },
});
